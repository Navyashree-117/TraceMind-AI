import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { detectAnomalies } from '@/lib/analysis'
import { getFileType, looksBinary, parseEvidence, validateFile } from '@/lib/parsers'
import { prisma } from '@/lib/server/db'
import { AppError, json, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { config } from '@/lib/server/env'
import { eventId, newEvidenceId, takeEventSeq } from '@/lib/server/ids'
import { logActivity } from '@/lib/server/activity'
import { contentTypeFor, putEvidence, removeEvidence } from '@/lib/server/storage'
import { toEvent, toEvidence } from '@/lib/server/dto'
import { rateLimit } from '@/lib/server/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

const chunk = <T,>(items: T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    const rows = await prisma.evidenceFile.findMany({
      where: { investigationId: id },
      orderBy: { uploadedAt: 'asc' },
    })
    return noStore(json(rows.map(toEvidence)))
  })
}

export async function POST(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    await rateLimit(`upload:${user.id}`, 120, 3600)

    const form = await req.formData()
    const file = form.get('file')
    if (!file || typeof file === 'string') {
      throw new AppError('Attach one evidence file in the "file" field.', 422, 'missing_file')
    }

    const name = (file.name.split(/[\\/]/).pop() ?? 'evidence').replace(/[^\w.\- ]/g, '_').slice(0, 160)
    const type = getFileType(name)
    if (!type) throw new AppError('Unsupported file type. Allowed: CSV, TXT, JSON, LOG, PDF.', 422, 'unsupported_type')

    const buffer = Buffer.from(await file.arrayBuffer())
    if (buffer.length === 0) throw new AppError('File is empty.', 422, 'empty_file')
    if (buffer.length > config.maxUploadBytes) {
      throw new AppError(
        `File exceeds the ${Math.round(config.maxUploadBytes / 1024 / 1024)} MB upload limit.`,
        413,
        'file_too_large',
      )
    }
    const clientError = validateFile({ name, size: buffer.length })
    if (clientError) throw new AppError(clientError, 422, 'invalid_file')

    const text = type === 'pdf' ? '' : buffer.toString('utf8')
    if (type !== 'pdf' && looksBinary(text)) {
      throw new AppError('File contains binary data and was rejected.', 422, 'binary_file')
    }

    const sha256 = createHash('sha256').update(buffer).digest('hex')
    const duplicate = await prisma.evidenceFile.findFirst({ where: { investigationId: id, sha256 } })
    if (duplicate) {
      throw new AppError(`Identical file already attached as ${duplicate.name}.`, 409, 'duplicate_evidence')
    }

    const evidenceId = newEvidenceId()
    await prisma.evidenceFile.create({
      data: {
        id: evidenceId,
        investigationId: id,
        name,
        type,
        size: buffer.length,
        sha256,
        storageKey: evidenceId,
        status: 'processing',
        uploadedById: user.id,
      },
    })

    try {
      await putEvidence(evidenceId, buffer, contentTypeFor(name))
    } catch (error) {
      await prisma.evidenceFile.delete({ where: { id: evidenceId } }).catch(() => undefined)
      throw error
    }

    if (type === 'pdf') {
      const updated = await prisma.evidenceFile.update({
        where: { id: evidenceId },
        data: {
          status: 'stored',
          statusMessage:
            'Registered with SHA-256 hash. PDF content extraction is not enabled on this deployment; the original is preserved.',
        },
      })
      await prisma.investigation.update({ where: { id }, data: { updatedAt: new Date() } })
      await logActivity(prisma, {
        investigationId: id,
        actorId: user.id,
        kind: 'evidence',
        message: `${name} registered (PDF, not parsed)`,
      })
      return noStore(json(toEvidence(updated), { status: 201 }))
    }

    let parsed: ReturnType<typeof parseEvidence> = []
    let parseFailed = false
    try {
      parsed = parseEvidence(text, type)
    } catch {
      parseFailed = true
    }

    if (parseFailed) {
      const updated = await prisma.evidenceFile.update({
        where: { id: evidenceId },
        data: { status: 'failed', statusMessage: 'Parsing failed. Original file preserved.' },
      })
      await logActivity(prisma, {
        investigationId: id,
        actorId: user.id,
        kind: 'evidence',
        message: `${name} could not be parsed`,
      })
      return noStore(json(toEvidence(updated), { status: 201 }))
    }

    if (parsed.length === 0) {
      const updated = await prisma.evidenceFile.update({
        where: { id: evidenceId },
        data: {
          status: 'no-events',
          eventCount: 0,
          statusMessage:
            'No timestamped records could be extracted. Original file preserved for manual review.',
        },
      })
      await prisma.investigation.update({ where: { id }, data: { updatedAt: new Date() } })
      await logActivity(prisma, {
        investigationId: id,
        actorId: user.id,
        kind: 'evidence',
        message: `${name} stored — no structured events found`,
      })
      return noStore(json(toEvidence(updated), { status: 201 }))
    }

    await prisma.$transaction(async (tx) => {
      const start = await takeEventSeq(tx, id, parsed.length)
      const rows = parsed.map((event, index) => ({
        investigationId: id,
        id: eventId(start + index),
        evidenceId,
        lineNumber: event.lineNumber,
        timestamp: new Date(event.timestamp),
        eventType: event.eventType,
        username: event.username ?? null,
        sourceIp: event.sourceIp ?? null,
        destIp: event.destIp ?? null,
        device: event.device ?? null,
        status: event.status ?? null,
        bytes: event.bytes !== undefined ? BigInt(Math.round(event.bytes)) : null,
        description: event.description,
      }))
      for (const part of chunk(rows, 500)) await tx.evidenceEvent.createMany({ data: part })

      await tx.evidenceFile.update({
        where: { id: evidenceId },
        data: {
          status: 'processed',
          eventCount: parsed.length,
          statusMessage: `${parsed.length} timestamped events extracted.`,
        },
      })
      const investigation = await tx.investigation.findUniqueOrThrow({ where: { id } })
      await tx.investigation.update({
        where: { id },
        data: { status: investigation.status === 'New' ? 'In Progress' : investigation.status },
      })
      await logActivity(tx, {
        investigationId: id,
        actorId: user.id,
        kind: 'evidence',
        message: `${name} processed — ${parsed.length} events extracted`,
      })
    })

    // Findings are derived; report how many the new evidence produced.
    const allEvents = await prisma.evidenceEvent.findMany({ where: { investigationId: id }, orderBy: [{ timestamp: 'asc' }, { id: 'asc' }] })
    const findings = detectAnomalies(id, allEvents.map(toEvent))
    await logActivity(prisma, {
      investigationId: id,
      actorId: user.id,
      kind: 'analysis',
      message: `Rule-based analysis re-run — ${findings.length} findings`,
    })

    const updated = await prisma.evidenceFile.findUniqueOrThrow({ where: { id: evidenceId } })
    return noStore(json(toEvidence(updated), { status: 201 }))
  })
}

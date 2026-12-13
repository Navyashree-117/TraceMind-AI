import { createHash, randomBytes } from 'node:crypto'
import type { User } from '@prisma/client'
import { parseEvidence } from '@/lib/parsers'
import { DEMO_FILES, DEMO_INVESTIGATION } from '@/lib/sample-data'
import { logActivity } from './activity'
import { prisma } from './db'
import { config } from './env'
import { hashPassword } from './passwords'
import { eventId, nextInvestigationId, newEvidenceId, randomToken, takeEventSeq } from './ids'
import { contentTypeFor, putEvidence } from './storage'

const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex')

/** Deletes abandoned demo workspaces (and cascades their evidence/events). */
export async function purgeExpiredDemoUsers() {
  const cutoff = new Date(Date.now() - config.demoRetentionHours * 3_600_000)
  await prisma.user.deleteMany({ where: { isDemo: true, createdAt: { lt: cutoff } } })
}

/** Creates an isolated demo account and seeds the synthetic case server-side. */
export async function seedDemoWorkspace(): Promise<User> {
  await purgeExpiredDemoUsers()

  const user = await prisma.user.create({
    data: {
      email: `demo-${randomBytes(8).toString('hex')}@tracemind.local`,
      name: 'Demo Analyst',
      passwordHash: await hashPassword(randomToken()),
      isDemo: true,
      settings: { create: {} },
    },
  })

  const createdAt = new Date(DEMO_INVESTIGATION.createdAt)
  const updatedAt = new Date(DEMO_INVESTIGATION.updatedAt)

  const investigationId = await prisma.$transaction(async (tx) => {
    const id = await nextInvestigationId(tx)
    await tx.investigation.create({
      data: {
        id,
        ownerId: user.id,
        title: DEMO_INVESTIGATION.title,
        description: DEMO_INVESTIGATION.description,
        category: DEMO_INVESTIGATION.category,
        priority: DEMO_INVESTIGATION.priority,
        status: DEMO_INVESTIGATION.status,
        notes: DEMO_INVESTIGATION.notes,
        isDemo: true,
        createdAt,
        updatedAt,
      },
    })
    await logActivity(tx, {
      investigationId: id,
      actorId: user.id,
      kind: 'created',
      message: `Investigation “${DEMO_INVESTIGATION.title}” created`,
      at: createdAt,
    })
    return id
  })

  for (const file of DEMO_FILES) {
    const parsed = parseEvidence(file.content, file.type)
    const evidenceId = newEvidenceId()
    const uploadedAt = new Date(file.uploadedAt)
    const status = parsed.length ? 'processed' : 'no-events'

    await prisma.evidenceFile.create({
      data: {
        id: evidenceId,
        investigationId,
        name: file.name,
        type: file.type,
        size: Buffer.byteLength(file.content, 'utf8'),
        sha256: sha256(file.content),
        storageKey: evidenceId,
        status,
        statusMessage: parsed.length
          ? `${parsed.length} timestamped events extracted.`
          : 'No timestamped records could be extracted. Original file preserved for manual review.',
        eventCount: parsed.length,
        uploadedById: user.id,
        uploadedAt,
      },
    })
    await putEvidence(evidenceId, Buffer.from(file.content, 'utf8'), contentTypeFor(file.name))

    if (parsed.length) {
      await prisma.$transaction(async (tx) => {
        const start = await takeEventSeq(tx, investigationId, parsed.length)
        await tx.evidenceEvent.createMany({
          data: parsed.map((event, index) => ({
            investigationId,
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
          })),
        })
      })
    }

    await logActivity(prisma, {
      investigationId,
      actorId: user.id,
      kind: 'evidence',
      message: `${file.name} processed — ${parsed.length} events extracted`,
      at: uploadedAt,
    })
  }

  await logActivity(prisma, {
    investigationId,
    actorId: user.id,
    kind: 'analysis',
    message: 'Rule-based analysis run',
    at: new Date('2026-03-14T09:48:00.000Z'),
  })

  return user
}

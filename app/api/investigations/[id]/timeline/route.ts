import type { NextRequest } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/server/db'
import { json, route } from '@/lib/server/errors'
import { noStore, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { timelineQuerySchema } from '@/lib/server/validation'
import { loadCaseData } from '@/lib/server/case-data'
import { toEvent } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)

    const query = timelineQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams))

    if (query.risk) {
      const data = await loadCaseData(id, user.id)
      const flagged = new Set(data.findings.flatMap((finding) => finding.eventIds))
      const filtered = data.events.filter((event) =>
        query.risk === 'flagged' ? flagged.has(event.id) : !flagged.has(event.id),
      )
      return noStore(json(filtered.slice(0, query.limit)))
    }

    const where: Prisma.EvidenceEventWhereInput = { investigationId: id }
    if (query.type) where.eventType = query.type
    if (query.evidenceId) where.evidenceId = query.evidenceId
    if (query.from || query.to) {
      where.timestamp = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      }
    }
    if (query.q) {
      where.OR = [
        { username: { contains: query.q, mode: 'insensitive' } },
        { sourceIp: { contains: query.q, mode: 'insensitive' } },
        { destIp: { contains: query.q, mode: 'insensitive' } },
        { device: { contains: query.q, mode: 'insensitive' } },
        { description: { contains: query.q, mode: 'insensitive' } },
      ]
    }

    const rows = await prisma.evidenceEvent.findMany({
      where,
      orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
      take: query.limit,
    })
    return noStore(json(rows.map(toEvent)))
  })
}

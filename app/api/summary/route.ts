import type { NextRequest } from 'next/server'
import { detectAnomalies, severityRank } from '@/lib/analysis'
import { prisma } from '@/lib/server/db'
import { json, route } from '@/lib/server/errors'
import { noStore } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { toEvent } from '@/lib/server/dto'
import { STATUSES, type Severity } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return route(async () => {
    const user = await requireUser(req)
    const [investigations, evidence, events, reviews] = await Promise.all([
      prisma.investigation.findMany({ where: { ownerId: user.id } }),
      prisma.evidenceFile.findMany({ where: { investigation: { ownerId: user.id } } }),
      prisma.evidenceEvent.findMany({
        where: { investigation: { ownerId: user.id } },
        orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
      }),
      prisma.findingReview.findMany({ where: { investigation: { ownerId: user.id } } }),
    ])

    const reviewMap = new Map(reviews.map((row) => [row.findingId, row.classification]))
    const eventsByCase = new Map<string, ReturnType<typeof toEvent>[]>()
    for (const event of events) {
      const dto = toEvent(event)
      const list = eventsByCase.get(dto.investigationId) ?? []
      list.push(dto)
      eventsByCase.set(dto.investigationId, list)
    }

    const findings = investigations.flatMap((investigation) =>
      detectAnomalies(investigation.id, eventsByCase.get(investigation.id) ?? []),
    )
    const active = findings.filter((finding) => reviewMap.get(finding.id) !== 'benign')

    const byStatus = STATUSES.map((status) => ({
      name: status,
      value: investigations.filter((investigation) => investigation.status === status).length,
    }))
    const bySeverity = (['Low', 'Medium', 'High', 'Critical'] as Severity[]).map((severity) => ({
      name: severity,
      value: active.filter((finding) => finding.severity === severity).length,
    }))

    return noStore(
      json({
        totalInvestigations: investigations.length,
        activeInvestigations: investigations.filter((investigation) =>
          ['New', 'In Progress', 'Under Review'].includes(investigation.status),
        ).length,
        completedInvestigations: investigations.filter((investigation) => investigation.status === 'Completed')
          .length,
        highRiskFindings: active.filter((finding) => severityRank(finding.severity) >= 3).length,
        evidenceProcessed: evidence.filter((file) => file.status === 'processed').length,
        evidenceTotal: evidence.length,
        byStatus,
        bySeverity,
      }),
    )
  })
}

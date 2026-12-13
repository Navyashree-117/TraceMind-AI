import { detectAnomalies } from '@/lib/analysis'
import { buildGraph } from '@/lib/graph'
import type {
  ActivityEntry,
  EvidenceEvent,
  EvidenceFile,
  Finding,
  FindingClassification,
  Investigation,
  Report,
} from '@/lib/types'
import type { GraphEntity, GraphLink } from '@/lib/graph'
import { prisma } from './db'
import { notFound } from './errors'
import { reviewsToMap, toActivity, toEvent, toEvidence, toInvestigation, toReport } from './dto'

export interface CaseData {
  investigation: Investigation
  evidence: EvidenceFile[]
  events: EvidenceEvent[]
  findings: Finding[]
  graph: { entities: GraphEntity[]; links: GraphLink[] }
  reviews: Record<string, FindingClassification>
  reports: Report[]
  activity: ActivityEntry[]
}

/** Loads a case the caller owns and derives findings/graph exactly like the UI. */
export async function loadCaseData(investigationId: string, ownerId: string): Promise<CaseData> {
  const row = await prisma.investigation.findFirst({
    where: { id: investigationId, ownerId },
    include: {
      evidence: { orderBy: { uploadedAt: 'asc' } },
      events: { orderBy: [{ timestamp: 'asc' }, { id: 'asc' }] },
      reviews: true,
      reports: { orderBy: { createdAt: 'desc' } },
      activity: { orderBy: { at: 'desc' }, take: 300 },
    },
  })
  if (!row) throw notFound('Investigation')

  const investigation = toInvestigation(row)
  const evidence = row.evidence.map(toEvidence)
  const events = row.events.map(toEvent)
  const findings = detectAnomalies(investigation.id, events)
  const graph = buildGraph(events, evidence, findings)
  const reviews = reviewsToMap(row.reviews)
  const reports = row.reports.map(toReport)
  const activity = row.activity.map(toActivity)

  return { investigation, evidence, events, findings, graph, reviews, reports, activity }
}

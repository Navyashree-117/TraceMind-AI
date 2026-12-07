'use client'

import { createContext, useContext, useMemo } from 'react'
import { detectAnomalies } from './analysis'
import { buildGraph } from './graph'
import { useStore } from './store'
import type { Finding } from './types'

export const HydrationContext = createContext(false)
export const useHydrated = () => useContext(HydrationContext)

export function useInvestigationData(id: string | undefined) {
  const investigations = useStore((s) => s.investigations)
  const allEvidence = useStore((s) => s.evidence)
  const allEvents = useStore((s) => s.events)
  const reviews = useStore((s) => s.reviews)
  const allReports = useStore((s) => s.reports)
  const allActivity = useStore((s) => s.activity)
  const ownerId = useStore((s) => s.ownerId)

  return useMemo(() => {
    const investigation = investigations.find((i) => i.id === id && i.ownerId === ownerId)
    const caseId = investigation?.id
    const evidence = caseId ? allEvidence.filter((e) => e.investigationId === caseId) : []
    const events = caseId
      ? allEvents.filter((e) => e.investigationId === caseId).sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      : []
    const findings = caseId ? detectAnomalies(caseId, events) : []
    const graph = buildGraph(events, evidence, findings)
    const reports = caseId ? allReports.filter((r) => r.investigationId === caseId) : []
    const activity = caseId ? allActivity.filter((a) => a.investigationId === caseId) : []
    return { investigation, evidence, events, findings, graph, reviews, reports, activity }
  }, [id, ownerId, investigations, allEvidence, allEvents, reviews, allReports, allActivity])
}

export type InvestigationData = ReturnType<typeof useInvestigationData>

export function useAllFindings() {
  const investigations = useStore((s) => s.investigations)
  const events = useStore((s) => s.events)
  return useMemo(() => {
    const out: Finding[] = []
    for (const inv of investigations) {
      out.push(...detectAnomalies(inv.id, events.filter((e) => e.investigationId === inv.id)))
    }
    return out
  }, [investigations, events])
}

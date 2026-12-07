'use client'

import { Search } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DemoBadge, EvidenceStatusBadge } from '@/components/app/badges'
import { CasePicker, NoInvestigations, useSelectedCase } from '@/components/app/case-picker'
import { LoadingBlock, PageContainer, PageHeader, Panel, selectClass } from '@/components/app/page-primitives'
import { Input } from '@/components/ui/input'
import { EvidenceTab } from '@/components/workspace/evidence-tab'
import { formatDateTime, formatSize } from '@/lib/format'
import { useHydrated, useInvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'

export function EvidenceView() {
  const hydrated = useHydrated()
  const { investigations, caseId } = useSelectedCase()
  const data = useInvestigationData(caseId)
  const allEvidence = useStore((s) => s.evidence)
  const tz = useStore((s) => s.settings.timezoneDisplay)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')

  const ids = new Set(investigations.map((i) => i.id))
  const library = useMemo(
    () =>
      allEvidence
        .filter((e) => ids.has(e.investigationId))
        .filter((e) => type === 'all' || e.type === type)
        .filter((e) => !query || `${e.name} ${e.investigationId} ${e.sha256}`.toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allEvidence, investigations, type, query],
  )

  if (!hydrated) return <PageContainer><LoadingBlock /></PageContainer>

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Evidence management"
        title="Evidence"
        description="Upload CSV, TXT, JSON, LOG or PDF evidence to a case. Originals are preserved with a SHA-256 fingerprint; events are extracted for analysis."
        actions={investigations.length > 0 && <CasePicker value={caseId} label="Upload to" />}
      />
      {investigations.length === 0 ? (
        <NoInvestigations what="evidence" />
      ) : (
        <>
          {data.investigation && <EvidenceTab data={data} />}
          <Panel
            title="Evidence library"
            description={`All files across your ${investigations.length} investigation${investigations.length === 1 ? '' : 's'}.`}
            actions={
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, case, hash" aria-label="Search evidence" className="h-9 w-56 pl-8" />
                </div>
                <select aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value)} className={selectClass}>
                  <option value="all">All types</option>
                  {['csv', 'txt', 'json', 'log', 'pdf'].map((t) => (
                    <option key={t} value={t}>{t.toUpperCase()}</option>
                  ))}
                </select>
              </div>
            }
          >
            {library.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {allEvidence.some((e) => ids.has(e.investigationId)) ? 'No evidence matches these filters.' : 'No evidence uploaded yet.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="py-2 pr-3 font-medium">File</th>
                      <th className="py-2 pr-3 font-medium">Case</th>
                      <th className="py-2 pr-3 font-medium">Size</th>
                      <th className="py-2 pr-3 font-medium">Events</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 font-medium">Uploaded</th>
                    </tr>
                  </thead>
                  <tbody>
                    {library.map((e) => (
                      <tr key={e.id} className="border-b border-border/60 last:border-0">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{e.name}</span>
                            {e.isDemo && <DemoBadge />}
                          </div>
                          <span className="font-mono text-xs text-muted-foreground" title={e.sha256}>{e.sha256.slice(0, 16)}…</span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <Link href={`/investigations/${encodeURIComponent(e.investigationId)}?tab=evidence`} className="font-mono text-xs text-lavender hover:text-foreground">
                            {e.investigationId}
                          </Link>
                        </td>
                        <td className="py-2.5 pr-3 tabular-nums text-muted-foreground">{formatSize(e.size)}</td>
                        <td className="py-2.5 pr-3 tabular-nums">{e.eventCount}</td>
                        <td className="py-2.5 pr-3"><EvidenceStatusBadge status={e.status} /></td>
                        <td className="py-2.5 text-muted-foreground">{formatDateTime(e.uploadedAt, tz)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </PageContainer>
  )
}

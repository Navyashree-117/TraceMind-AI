'use client'

import Link from 'next/link'
import { CasePicker, NoInvestigations, useSelectedCase } from '@/components/app/case-picker'
import { LoadingBlock, PageContainer, PageHeader, Panel } from '@/components/app/page-primitives'
import { buttonVariants } from '@/components/ui/button'
import { AnalysisTab } from '@/components/workspace/analysis-tab'
import { ConnectionsTab } from '@/components/workspace/connections-tab'
import { useHydrated, useInvestigationData } from '@/lib/hooks'
import type { Severity } from '@/lib/types'
import { cn } from '@/lib/utils'

const LEVELS: Severity[] = ['Critical', 'High', 'Medium', 'Low']

export function AnalysisView({ view }: { view: 'findings' | 'connections' }) {
  const hydrated = useHydrated()
  const { investigations, caseId } = useSelectedCase()
  const data = useInvestigationData(caseId)

  if (!hydrated) return <PageContainer><LoadingBlock /></PageContainer>

  const tabHref = (v: string) => `/analysis?${new URLSearchParams({ ...(caseId ? { case: caseId } : {}), view: v })}`

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Analysis"
        title="Anomaly detection"
        description="Rule-based detection over extracted evidence events: repeated failed logins, unfamiliar IPs, unusual login times, shared IPs and abnormal network activity. Findings are leads, not proof."
        actions={investigations.length > 0 && <CasePicker value={caseId} />}
      />
      {investigations.length === 0 ? (
        <NoInvestigations what="analysis" />
      ) : data.investigation ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Panel className="gap-1 p-4">
              <p className="text-xs text-muted-foreground">Events analysed</p>
              <p className="text-2xl font-semibold tabular-nums">{data.events.length}</p>
            </Panel>
            {LEVELS.map((l) => (
              <Panel key={l} className="gap-1 p-4">
                <p className="text-xs text-muted-foreground">{l} findings</p>
                <p className="text-2xl font-semibold tabular-nums">{data.findings.filter((f) => f.severity === l).length}</p>
              </Panel>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Analysis view">
            {(['findings', 'connections'] as const).map((v) => (
              <Link
                key={v}
                href={tabHref(v)}
                replace
                scroll={false}
                role="tab"
                aria-selected={view === v}
                className={cn(buttonVariants({ variant: view === v ? 'default' : 'outline' }), 'h-8 px-3 capitalize')}
              >
                {v === 'findings' ? 'Findings' : 'Relationship map'}
              </Link>
            ))}
            <Link href={`/investigations/${encodeURIComponent(data.investigation.id)}?tab=timeline`} className="ml-auto text-sm text-lavender hover:text-foreground">
              Open timeline →
            </Link>
          </div>
          {view === 'findings' ? <AnalysisTab data={data} /> : <ConnectionsTab data={data} />}
        </>
      ) : null}
    </PageContainer>
  )
}

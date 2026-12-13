'use client'

import { ArrowLeft, FileText, FolderX } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { DemoBadge, PriorityBadge, StatusBadge } from '@/components/app/badges'
import { EmptyState, LoadingBlock, PageContainer } from '@/components/app/page-primitives'
import { buttonVariants } from '@/components/ui/button'
import { formatDate } from '@/lib/format'
import { useHydrated, useInvestigationData } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { AnalysisTab } from './analysis-tab'
import { ConnectionsTab } from './connections-tab'
import { EvidenceTab } from './evidence-tab'
import { ReportsPanel } from '@/components/reports/reports-panel'
import { NotesTab } from './notes-tab'
import { OverviewTab } from './overview-tab'
import { TimelineTab } from './timeline-tab'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'evidence', label: 'Evidence' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'analysis', label: 'Analysis' },
  { id: 'connections', label: 'Connections' },
  { id: 'reports', label: 'Reports' },
  { id: 'notes', label: 'Notes & activity' },
] as const

type TabId = (typeof TABS)[number]['id']

export function WorkspaceView({ id }: { id: string }) {
  const hydrated = useHydrated()
  const params = useSearchParams()
  const data = useInvestigationData(id)
  const requested = params.get('tab')
  const tab: TabId = TABS.some((t) => t.id === requested) ? (requested as TabId) : 'overview'

  if (!hydrated) return <PageContainer><LoadingBlock /></PageContainer>

  const inv = data.investigation
  if (!inv) {
    return (
      <PageContainer>
        <EmptyState
          icon={<FolderX className="size-5" />}
          title="Investigation not found"
          description={`No case with ID ${id} exists in this browser. It may have been deleted.`}
          action={<Link href="/investigations" className={buttonVariants({ variant: 'outline' })}>Back to investigations</Link>}
        />
      </PageContainer>
    )
  }

  const counts: Partial<Record<TabId, number>> = {
    evidence: data.evidence.length,
    timeline: data.events.length,
    analysis: data.findings.length,
  }

  return (
    <PageContainer className="gap-5">
      <div className="flex flex-col gap-4">
        <Link href="/investigations" className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden="true" /> Investigations
        </Link>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm text-lavender">{inv.id}</span>
              <StatusBadge status={inv.status} />
              <PriorityBadge priority={inv.priority} />
              {inv.isDemo && <DemoBadge />}
            </div>
            <h1 className="font-serif text-3xl font-semibold text-balance text-foreground md:text-4xl">{inv.title}</h1>
            <p className="text-sm text-muted-foreground">
              {inv.category} · Opened {formatDate(inv.createdAt)} · Last modified {formatDate(inv.updatedAt)}
            </p>
          </div>
          <Link href={`/reports?case=${encodeURIComponent(inv.id)}`} className={cn(buttonVariants({ variant: 'outline' }), 'h-9 gap-1.5 px-3')}>
            <FileText className="size-4" aria-hidden="true" /> Generate report
          </Link>
        </div>
      </div>

      <nav aria-label="Investigation sections" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <ul className="flex w-max gap-1 border-b border-border">
          {TABS.map((t) => {
            const active = t.id === tab
            return (
              <li key={t.id}>
                <Link
                  href={`/investigations/${encodeURIComponent(inv.id)}?tab=${t.id}`}
                  replace
                  scroll={false}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    '-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition-colors',
                    active ? 'border-violet-bright text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t.label}
                  {counts[t.id] !== undefined && (
                    <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{counts[t.id]}</span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      {tab === 'overview' && <OverviewTab data={data} />}
      {tab === 'evidence' && <EvidenceTab data={data} />}
      {tab === 'timeline' && <TimelineTab data={data} />}
      {tab === 'analysis' && <AnalysisTab data={data} />}
      {tab === 'connections' && <ConnectionsTab data={data} />}
      {tab === 'reports' && <ReportsPanel data={data} />}
      {tab === 'notes' && <NotesTab data={data} />}
    </PageContainer>
  )
}

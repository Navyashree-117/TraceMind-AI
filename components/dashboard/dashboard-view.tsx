'use client'

import { Activity, ArrowRight, FileSearch, FolderOpen, Plus, ShieldAlert } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { DemoBadge, PriorityBadge, StatusBadge } from '@/components/app/badges'
import { CreateInvestigationDialog } from '@/components/app/create-investigation-dialog'
import { EmptyState, LoadingBlock, PageContainer, PageHeader, Panel } from '@/components/app/page-primitives'
import { Button } from '@/components/ui/button'
import { relativeTime } from '@/lib/format'
import { useAllFindings, useHydrated } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import { STATUSES, type Severity } from '@/lib/types'

const SEVERITY_COLORS: Record<Severity, string> = {
  Low: '#a7aec3',
  Medium: '#f5b942',
  High: '#f04491',
  Critical: '#ff2f7a',
}

const tooltipStyle = {
  contentStyle: { background: '#0d1325', border: '1px solid #20283b', borderRadius: 8, fontSize: 12 },
  labelStyle: { color: '#f5f3ff' },
  itemStyle: { color: '#a7aec3' },
  cursor: { fill: 'rgb(139 69 255 / 0.08)' },
}

export function DashboardView() {
  const hydrated = useHydrated()
  const investigations = useStore((s) => s.investigations)
  const evidence = useStore((s) => s.evidence)
  const activity = useStore((s) => s.activity)
  const reviews = useStore((s) => s.reviews)
  const findings = useAllFindings()

  const stats = useMemo(() => {
    const active = investigations.filter((i) => ['New', 'In Progress', 'Under Review'].includes(i.status)).length
    const completed = investigations.filter((i) => i.status === 'Completed').length
    const highRisk = findings.filter((f) => (f.severity === 'High' || f.severity === 'Critical') && reviews[f.id] !== 'benign').length
    const processed = evidence.filter((e) => e.status === 'processed').length
    return [
      { label: 'Total investigations', value: investigations.length, icon: FolderOpen },
      { label: 'Active cases', value: active, icon: Activity },
      { label: 'Completed', value: completed, icon: FileSearch },
      { label: 'High-risk findings', value: highRisk, icon: ShieldAlert, alert: highRisk > 0 },
      { label: 'Evidence processed', value: `${processed}/${evidence.length}`, icon: FileSearch },
    ]
  }, [investigations, evidence, findings, reviews])

  const byStatus = STATUSES.map((s) => ({ name: s, value: investigations.filter((i) => i.status === s).length }))
  const bySeverity = (['Low', 'Medium', 'High', 'Critical'] as Severity[]).map((s) => ({
    name: s,
    value: findings.filter((f) => f.severity === s && reviews[f.id] !== 'benign').length,
  }))
  const recent = [...investigations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6)

  const newButton = (
    <CreateInvestigationDialog
      trigger={
        <Button className="h-9 gap-1.5 px-3">
          <Plus className="size-4" aria-hidden="true" /> New investigation
        </Button>
      }
    />
  )

  if (!hydrated) {
    return (
      <PageContainer>
        <PageHeader eyebrow="Overview" title="Dashboard" />
        <LoadingBlock />
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="Every figure below is computed from investigations and evidence stored in this browser."
        actions={newButton}
      />

      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {stats.map(({ label, value, icon: Icon, alert }) => (
          <li key={label} className="glass flex flex-col gap-3 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{label}</span>
              <Icon className={alert ? 'size-4 text-alert' : 'size-4 text-lavender'} aria-hidden="true" />
            </div>
            <span className="text-3xl font-semibold tabular-nums text-foreground">{value}</span>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Investigations by status">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byStatus} margin={{ left: -24, right: 8 }}>
                <CartesianGrid stroke="#171e31" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#a7aec3', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#a7aec3', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="value" name="Cases" fill="#762bff" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Active findings by severity" description="Excludes findings an investigator classified as benign.">
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySeverity} margin={{ left: -24, right: 8 }}>
                <CartesianGrid stroke="#171e31" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#a7aec3', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#a7aec3', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...tooltipStyle} />
                <Bar dataKey="value" name="Findings" radius={[6, 6, 0, 0]} maxBarSize={48}>
                  {bySeverity.map((d) => <Cell key={d.name} fill={SEVERITY_COLORS[d.name as Severity]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Recent investigations"
          actions={
            <Link href="/investigations" className="flex items-center gap-1 text-sm text-lavender hover:text-foreground">
              View all <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {recent.length === 0 ? (
            <EmptyState icon={<FolderOpen className="size-5" />} title="No investigations yet" description="Create a case to start attaching and analysing evidence." action={newButton} />
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {recent.map((inv) => (
                <li key={inv.id}>
                  <Link href={`/investigations/${inv.id}`} className="flex flex-col gap-2 rounded-lg px-2 py-3 transition-colors hover:bg-accent/60 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                        {inv.id} {inv.isDemo && <DemoBadge />}
                      </span>
                      <span className="truncate text-sm font-medium text-foreground">{inv.title}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <PriorityBadge priority={inv.priority} />
                      <StatusBadge status={inv.status} />
                      <span className="w-24 text-right text-xs text-muted-foreground">{relativeTime(inv.updatedAt)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Recent activity">
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activity recorded.</p>
          ) : (
            <ol className="flex flex-col gap-3">
              {activity.slice(0, 8).map((a) => (
                <li key={a.id} className="flex gap-3">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-lavender" aria-hidden="true" />
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link href={`/investigations/${a.investigationId}`} className="text-sm leading-snug text-foreground text-pretty hover:text-lavender">
                      {a.message}
                    </Link>
                    <span className="text-xs text-muted-foreground">
                      <span className="font-mono">{a.investigationId}</span> · {relativeTime(a.at)}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </PageContainer>
  )
}

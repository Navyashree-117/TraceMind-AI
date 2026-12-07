'use client'

import { ArrowRight, Upload } from 'lucide-react'
import Link from 'next/link'
import { toast } from 'sonner'
import { EvidenceStatusBadge, SeverityBadge } from '@/components/app/badges'
import { EmptyState, Panel, selectClass } from '@/components/app/page-primitives'
import { buttonVariants } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { severityRank } from '@/lib/analysis'
import { formatDateTime } from '@/lib/format'
import type { InvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import { CATEGORIES, PRIORITIES, STATUSES, type Category, type InvestigationStatus, type Priority } from '@/lib/types'

export function OverviewTab({ data }: { data: InvestigationData }) {
  const inv = data.investigation!
  const setStatus = useStore((s) => s.setStatus)
  const update = useStore((s) => s.updateInvestigation)
  const log = useStore((s) => s.log)
  const tz = useStore((s) => s.settings.timezoneDisplay)

  const active = data.findings.filter((f) => data.reviews[f.id] !== 'benign')
  const top = [...active].sort((a, b) => severityRank(b.severity) - severityRank(a.severity)).slice(0, 5)
  const accounts = new Set(data.events.map((e) => e.username).filter(Boolean)).size
  const ips = new Set(data.events.flatMap((e) => [e.sourceIp, e.destIp]).filter(Boolean)).size
  const first = data.events[0]
  const last = data.events[data.events.length - 1]

  const stats = [
    { label: 'Evidence files', value: data.evidence.length },
    { label: 'Extracted events', value: data.events.length },
    { label: 'Active findings', value: active.length },
    { label: 'Accounts', value: accounts },
    { label: 'IP addresses', value: ips },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div className="flex flex-col gap-4 xl:col-span-2">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {stats.map((s) => (
            <li key={s.label} className="glass flex flex-col gap-1 rounded-xl p-3">
              <span className="text-xs text-muted-foreground">{s.label}</span>
              <span className="text-2xl font-semibold tabular-nums">{s.value}</span>
            </li>
          ))}
        </ul>

        <Panel title="Description">
          <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{inv.description || 'No description provided.'}</p>
          {first && last && (
            <p className="text-xs text-muted-foreground">
              Evidence window: <span className="font-mono text-foreground">{formatDateTime(first.timestamp, tz)}</span> →{' '}
              <span className="font-mono text-foreground">{formatDateTime(last.timestamp, tz)}</span>
            </p>
          )}
        </Panel>

        <Panel
          title="Highest-severity findings"
          description="Rule-based anomalies. They indicate unusual behaviour, not proof of malicious activity."
          actions={
            <Link href={`?tab=analysis`} className="flex items-center gap-1 text-sm text-lavender hover:text-foreground">
              All findings <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {top.length === 0 ? (
            <EmptyState
              icon={<Upload className="size-5" />}
              title={data.events.length ? 'No anomalies detected' : 'No evidence analysed yet'}
              description={data.events.length ? 'The detection rules found nothing unusual in the extracted events.' : 'Upload CSV, JSON, TXT or LOG evidence to run anomaly detection.'}
              action={!data.events.length ? <Link href="?tab=evidence" className={buttonVariants()}>Upload evidence</Link> : undefined}
            />
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {top.map((f) => (
                <li key={f.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-medium">{f.title}</span>
                    <span className="text-xs leading-relaxed text-muted-foreground">{f.reason}</span>
                  </div>
                  <SeverityBadge severity={f.severity} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="flex flex-col gap-4">
        <Panel title="Case details">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ov-status">Status</Label>
              <select
                id="ov-status"
                value={inv.status}
                onChange={(e) => { setStatus(inv.id, e.target.value as InvestigationStatus); toast.success(`Status set to ${e.target.value}`) }}
                className={selectClass}
              >
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ov-priority">Priority</Label>
              <select
                id="ov-priority"
                value={inv.priority}
                onChange={(e) => { update(inv.id, { priority: e.target.value as Priority }); log(inv.id, 'updated', `Priority changed to ${e.target.value}`) }}
                className={selectClass}
              >
                {PRIORITIES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ov-category">Category</Label>
              <select
                id="ov-category"
                value={inv.category}
                onChange={(e) => { update(inv.id, { category: e.target.value as Category }); log(inv.id, 'updated', `Category changed to ${e.target.value}`) }}
                className={selectClass}
              >
                {CATEGORIES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          </div>
        </Panel>

        <Panel title="Evidence" actions={<Link href="?tab=evidence" className="text-sm text-lavender hover:text-foreground">Manage</Link>}>
          {data.evidence.length === 0 ? (
            <p className="text-sm text-muted-foreground">No evidence attached.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.evidence.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs">{e.name}</span>
                  <EvidenceStatusBadge status={e.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}

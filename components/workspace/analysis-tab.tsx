'use client'

import { ChevronDown, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ReviewBadge, SeverityBadge } from '@/components/app/badges'
import { EmptyState, Panel, selectClass } from '@/components/app/page-primitives'
import { RULE_LABELS, severityRank } from '@/lib/analysis'
import { formatDateTime } from '@/lib/format'
import type { InvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import type { FindingClassification } from '@/lib/types'
import { cn } from '@/lib/utils'

const REVIEW_OPTIONS: { value: FindingClassification; label: string }[] = [
  { value: 'unreviewed', label: 'Unreviewed' },
  { value: 'confirmed-suspicious', label: 'Confirmed suspicious' },
  { value: 'needs-follow-up', label: 'Needs follow-up' },
  { value: 'benign', label: 'Benign' },
]

export function AnalysisTab({ data }: { data: InvestigationData }) {
  const inv = data.investigation!
  const setReview = useStore((s) => s.setReview)
  const tz = useStore((s) => s.settings.timezoneDisplay)
  const [severity, setSeverity] = useState('all')
  const [review, setReviewFilter] = useState('all')
  const [open, setOpen] = useState<string | null>(null)

  const findings = useMemo(
    () =>
      [...data.findings]
        .filter((f) => severity === 'all' || f.severity === severity)
        .filter((f) => review === 'all' || (data.reviews[f.id] ?? 'unreviewed') === review)
        .sort((a, b) => severityRank(b.severity) - severityRank(a.severity) || a.timestamp.localeCompare(b.timestamp)),
    [data.findings, data.reviews, severity, review],
  )

  if (data.findings.length === 0) {
    return (
      <Panel>
        <EmptyState
          icon={<ShieldCheck className="size-5" />}
          title={data.events.length ? 'No anomalies detected' : 'Nothing to analyse yet'}
          description={data.events.length ? 'None of the six detection rules matched the extracted events.' : 'Findings appear automatically once evidence produces events.'}
        />
      </Panel>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="note" className="rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm leading-relaxed text-pretty text-warning">
        Findings are produced by deterministic rules over this case&apos;s evidence. An anomaly is unusual behaviour, not proof of malicious activity. Classify each finding after review.
      </div>

      <Panel
        title="Findings"
        description={`${findings.length} of ${data.findings.length} shown. Marking a finding benign removes it from dashboards, risk badges and reports.`}
        actions={
          <div className="flex gap-2">
            <select aria-label="Filter by severity" value={severity} onChange={(e) => setSeverity(e.target.value)} className={selectClass}>
              <option value="all">All severities</option>
              {['Critical', 'High', 'Medium', 'Low'].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select aria-label="Filter by review state" value={review} onChange={(e) => setReviewFilter(e.target.value)} className={selectClass}>
              <option value="all">All review states</option>
              {REVIEW_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        }
      >
        <ul className="flex flex-col gap-3">
          {findings.map((f) => {
            const state = data.reviews[f.id] ?? 'unreviewed'
            const isOpen = open === f.id
            const evs = data.events.filter((e) => f.eventIds.includes(e.id))
            return (
              <li key={f.id} className={cn('rounded-xl border border-border bg-background/40', state === 'benign' && 'opacity-60')}>
                <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={f.severity} />
                      <ReviewBadge value={state} />
                      <span className="text-xs text-muted-foreground">{RULE_LABELS[f.rule]}</span>
                    </div>
                    <h3 className="font-medium text-foreground">{f.title}</h3>
                    <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{f.reason}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {f.entityType} {f.entity} · {formatDateTime(f.timestamp, tz)} · {f.eventIds.length} supporting event{f.eventIds.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <label className="sr-only" htmlFor={`review-${f.id}`}>Classification for {f.title}</label>
                    <select
                      id={`review-${f.id}`}
                      value={state}
                      onChange={(e) => {
                        const opt = REVIEW_OPTIONS.find((o) => o.value === e.target.value)!
                        setReview(f.id, inv.id, opt.value, `${f.title}: ${opt.label}`)
                        toast.success(`Classified as ${opt.label.toLowerCase()}`)
                      }}
                      className={selectClass}
                    >
                      {REVIEW_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : f.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-1.5 border-t border-hairline px-4 py-2 text-xs text-lavender hover:text-foreground"
                >
                  <ChevronDown className={cn('size-3.5 transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
                  {isOpen ? 'Hide' : 'Show'} supporting evidence
                </button>
                {isOpen && (
                  <ul className="flex flex-col gap-1 border-t border-hairline px-4 py-3">
                    {evs.map((e) => (
                      <li key={e.id} className="flex flex-col gap-0.5 font-mono text-xs sm:flex-row sm:gap-3">
                        <span className="shrink-0 text-muted-foreground">{formatDateTime(e.timestamp, tz)}</span>
                        <span className="text-foreground">{e.description}</span>
                        <span className="shrink-0 text-muted-foreground sm:ml-auto">
                          {data.evidence.find((x) => x.id === e.evidenceId)?.name}:{e.lineNumber}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      </Panel>
    </div>
  )
}

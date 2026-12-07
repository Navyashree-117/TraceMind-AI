'use client'

import { Clock, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { SeverityBadge } from '@/components/app/badges'
import { EmptyState, Panel, selectClass } from '@/components/app/page-primitives'
import { Input } from '@/components/ui/input'
import { eventRisk, formatBytes } from '@/lib/analysis'
import { formatDateTime } from '@/lib/format'
import type { InvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

export function TimelineTab({ data }: { data: InvestigationData }) {
  const tz = useStore((s) => s.settings.timezoneDisplay)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('all')
  const [file, setFile] = useState('all')
  const [risk, setRisk] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)

  const types = useMemo(() => [...new Set(data.events.map((e) => e.eventType))].sort(), [data.events])
  const activeFindings = useMemo(() => data.findings.filter((f) => data.reviews[f.id] !== 'benign'), [data.findings, data.reviews])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.events
      .map((e) => ({ e, risk: eventRisk(e.id, activeFindings) }))
      .filter(({ e, risk: r }) =>
        (type === 'all' || e.eventType === type) &&
        (file === 'all' || e.evidenceId === file) &&
        (risk === 'all' || (risk === 'flagged' ? !!r : !r)) &&
        (!q || `${e.username ?? ''} ${e.sourceIp ?? ''} ${e.destIp ?? ''} ${e.device ?? ''} ${e.description}`.toLowerCase().includes(q)),
      )
  }, [data.events, activeFindings, query, type, file, risk])

  if (data.events.length === 0) {
    return (
      <Panel>
        <EmptyState icon={<Clock className="size-5" />} title="No events extracted" description="Upload parseable evidence (CSV, JSON, TXT, LOG) to build a chronological timeline." />
      </Panel>
    )
  }

  const selectedEvent = data.events.find((e) => e.id === selected)
  const selectedFindings = selectedEvent ? activeFindings.filter((f) => f.eventIds.includes(selectedEvent.id)) : []

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Panel className="xl:col-span-2" title="Event timeline" description={`${rows.length} of ${data.events.length} events, oldest first. Times shown in ${tz}.`}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="User, IP, device…" aria-label="Search events" className="h-9 pl-9" />
          </div>
          <select aria-label="Filter by event type" value={type} onChange={(e) => setType(e.target.value)} className={selectClass}>
            <option value="all">All event types</option>
            {types.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
          </select>
          <select aria-label="Filter by evidence file" value={file} onChange={(e) => setFile(e.target.value)} className={selectClass}>
            <option value="all">All evidence</option>
            {data.evidence.filter((f) => f.eventCount > 0).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <select aria-label="Filter by risk" value={risk} onChange={(e) => setRisk(e.target.value)} className={selectClass}>
            <option value="all">All events</option>
            <option value="flagged">Flagged only</option>
            <option value="clear">Not flagged</option>
          </select>
        </div>

        <ol className="relative flex flex-col">
          {rows.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">No events match these filters.</li>}
          {rows.map(({ e, risk: r }) => (
            <li key={e.id} className="relative flex gap-3 pl-1">
              <span className="flex flex-col items-center" aria-hidden="true">
                <span className={cn('mt-4 size-2.5 shrink-0 rounded-full', r === 'High' || r === 'Critical' ? 'bg-alert' : r ? 'bg-warning' : 'bg-lavender/60')} />
                <span className="w-px flex-1 bg-border" />
              </span>
              <button
                type="button"
                onClick={() => setSelected(e.id)}
                aria-pressed={selected === e.id}
                className={cn('my-1 flex min-w-0 flex-1 flex-col gap-1 rounded-lg px-3 py-2 text-left transition-colors', selected === e.id ? 'bg-violet/15 ring-1 ring-violet/50' : 'hover:bg-accent/50')}
              >
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  <time dateTime={e.timestamp} className="font-mono text-muted-foreground">{formatDateTime(e.timestamp, tz)}</time>
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">{e.eventType}</span>
                  {e.status && <span className={e.status === 'failure' ? 'text-alert' : 'text-success'}>{e.status}</span>}
                  {r && <SeverityBadge severity={r} />}
                </span>
                <span className="text-sm leading-snug text-pretty">{e.description}</span>
                <span className="flex flex-wrap gap-x-3 font-mono text-xs text-muted-foreground">
                  {e.username && <span>user {e.username}</span>}
                  {e.sourceIp && <span>src {e.sourceIp}</span>}
                  {e.destIp && <span>dst {e.destIp}</span>}
                  {e.device && <span>dev {e.device}</span>}
                  {e.bytes ? <span>{formatBytes(e.bytes)}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel title="Event detail" className="h-fit xl:sticky xl:top-20">
        {!selectedEvent ? (
          <p className="text-sm text-muted-foreground">Select an event to see its source and related findings.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              {[
                ['Event ID', selectedEvent.id],
                ['Timestamp', formatDateTime(selectedEvent.timestamp, tz)],
                ['Type', selectedEvent.eventType],
                ['User', selectedEvent.username],
                ['Source IP', selectedEvent.sourceIp],
                ['Destination IP', selectedEvent.destIp],
                ['Device', selectedEvent.device],
                ['Status', selectedEvent.status],
                ['Bytes', selectedEvent.bytes ? formatBytes(selectedEvent.bytes) : undefined],
                ['Evidence', data.evidence.find((f) => f.id === selectedEvent.evidenceId)?.name],
                ['Source line', String(selectedEvent.lineNumber)],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-mono text-xs break-all text-foreground">{v}</dd>
                  </div>
                ))}
            </dl>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Related findings</h3>
              {selectedFindings.length === 0 ? (
                <p className="text-sm text-muted-foreground">This event is not part of any active finding.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {selectedFindings.map((f) => (
                    <li key={f.id} className="flex flex-col gap-1 rounded-lg border border-border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{f.title}</span>
                        <SeverityBadge severity={f.severity} />
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">{f.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Panel>
    </div>
  )
}

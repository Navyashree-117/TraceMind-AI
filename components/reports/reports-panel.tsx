'use client'

import { Download, FilePlus2, FileText, Printer, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DemoBadge } from '@/components/app/badges'
import { ConfirmDialog } from '@/components/app/confirm-dialog'
import { EmptyState, Panel, selectClass } from '@/components/app/page-primitives'
import { Button } from '@/components/ui/button'
import { API_BASE_URL, isBackendConfigured } from '@/lib/api/client'
import { reportsApi } from '@/lib/api/services'
import { formatDateTime } from '@/lib/format'
import type { InvestigationData } from '@/lib/hooks'
import { buildReport, type ReportDocument } from '@/lib/report'
import { useStore } from '@/lib/store'
import { REPORT_TYPES, type ReportType } from '@/lib/types'
import { cn } from '@/lib/utils'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

function toHtml(doc: ReportDocument) {
  const sections = doc.sections
    .map(
      (s) => `<section><h2>${esc(s.title)}</h2>${(s.paragraphs ?? []).map((p) => `<p>${esc(p)}</p>`).join('')}${
        s.table
          ? `<table><thead><tr>${s.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows
              .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
              .join('')}</tbody></table>`
          : ''
      }</section>`,
    )
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>
body{font:13px/1.5 system-ui,sans-serif;color:#111;max-width:820px;margin:32px auto;padding:0 24px}
h1{font-size:24px;margin:0}h2{font-size:15px;margin:24px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px}
.sub{color:#555}.demo{display:inline-block;margin-top:8px;padding:2px 8px;border:1px solid #b45309;color:#b45309;border-radius:4px;font-size:11px}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}th{background:#f3f3f3}
</style></head><body><h1>${esc(doc.title)}</h1><p class="sub">${esc(doc.subtitle)} · Generated ${esc(formatDateTime(doc.generatedAt))}</p>${
    doc.isDemo ? '<span class="demo">SYNTHETIC DEMO DATA</span>' : ''
  }${sections}</body></html>`
}

export function ReportsPanel({ data }: { data: InvestigationData }) {
  const inv = data.investigation!
  const addReport = useStore((s) => s.addReport)
  const deleteReport = useStore((s) => s.deleteReport)
  const tz = useStore((s) => s.settings.timezoneDisplay)
  const [type, setType] = useState<ReportType>('Complete Investigation Report')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  const selected = data.reports.find((r) => r.id === selectedId) ?? data.reports[0]
  const doc = useMemo(() => (selected ? buildReport(data, selected.type, selected.createdAt) : null), [data, selected])

  async function generate() {
    setGenerating(true)
    try {
      const r = await addReport(inv.id, type)
      setSelectedId(r.id)
      toast.success(`${type} generated`)
    } catch (error) {
      toast.error('The report could not be generated.', {
        description: error instanceof Error ? error.message : 'The server could not be reached.',
      })
    } finally {
      setGenerating(false)
    }
  }

  function downloadPdf() {
    if (!selected) return
    // Same-origin by default; the cookie authenticates the download.
    window.open(`${API_BASE_URL}${reportsApi.pdfUrl(inv.id, selected.id)}`, '_blank', 'noopener')
  }

  function exportHtml(print: boolean) {
    if (!doc) return
    const html = toHtml(doc)
    if (print) {
      const w = window.open('', '_blank')
      if (!w) return toast.error('Allow pop-ups to print or save as PDF.')
      w.document.write(html)
      w.document.close()
      w.focus()
      w.print()
      return
    }
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `${inv.id}-${doc.title.replace(/\s+/g, '-')}.html` })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <div className="flex flex-col gap-4">
        <Panel title="Generate report" description="Reports are built from this case's current evidence, findings and reviews.">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-xs text-muted-foreground">Report type</span>
            <select value={type} onChange={(e) => setType(e.target.value as ReportType)} className={selectClass}>
              {REPORT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <Button onClick={generate} disabled={generating}>
            <FilePlus2 className="size-4" aria-hidden="true" /> {generating ? 'Generating…' : 'Generate'}
          </Button>
          {!data.events.length && (
            <p className="text-xs leading-relaxed text-warning">No events extracted yet — the report will state that no evidence has been analysed.</p>
          )}
        </Panel>
        <Panel title={`Generated reports (${data.reports.length})`}>
          {data.reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reports yet.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {data.reports.map((r) => (
                <li key={r.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    aria-current={selected?.id === r.id}
                    className={cn(
                      'flex flex-1 flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent/60',
                      selected?.id === r.id && 'bg-violet/15',
                    )}
                  >
                    <span className="text-sm text-foreground">{r.type}</span>
                    <span className="text-xs text-muted-foreground">{formatDateTime(r.createdAt, tz)}</span>
                  </button>
                  <ConfirmDialog
                    title="Delete report?"
                    description="This removes the generated report record. Evidence and findings are not affected."
                    confirmLabel="Delete"
                    onConfirm={() => deleteReport(r.id)}
                    trigger={
                      <Button variant="ghost" size="icon" aria-label={`Delete ${r.type}`}>
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        title="Preview"
        actions={
          doc && (
            <div className="flex gap-2">
              {isBackendConfigured && (
                <Button variant="outline" size="sm" onClick={downloadPdf}>
                  <FileText className="size-4" aria-hidden="true" /> PDF
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => exportHtml(false)}>
                <Download className="size-4" aria-hidden="true" /> HTML
              </Button>
              <Button size="sm" onClick={() => exportHtml(true)}>
                <Printer className="size-4" aria-hidden="true" /> Print / PDF
              </Button>
            </div>
          )
        }
      >
        {!doc ? (
          <EmptyState icon={<FileText className="size-5" aria-hidden="true" />} title="No report selected" description="Generate a report to preview it here." />
        ) : (
          <article className="flex flex-col gap-5 rounded-xl border border-border bg-background/40 p-5">
            <header className="flex flex-col gap-1">
              <h3 className="font-serif text-2xl font-semibold text-foreground">{doc.title}</h3>
              <p className="text-sm text-muted-foreground">{doc.subtitle} · Generated {formatDateTime(doc.generatedAt, tz)}</p>
              {doc.isDemo && <DemoBadge />}
            </header>
            {doc.sections.map((s) => (
              <section key={s.title} className="flex flex-col gap-2">
                <h4 className="border-b border-border pb-1 text-sm font-semibold text-lavender">{s.title}</h4>
                {s.paragraphs?.map((p, i) => (
                  <p key={i} className="text-sm leading-relaxed text-foreground text-pretty">{p}</p>
                ))}
                {s.table && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-muted-foreground">
                        <tr>{s.table.head.map((h) => <th key={h} className="border-b border-border py-1.5 pr-3 font-medium">{h}</th>)}</tr>
                      </thead>
                      <tbody>
                        {s.table.rows.map((r, i) => (
                          <tr key={i} className="border-b border-border/50 last:border-0">
                            {r.map((c, j) => <td key={j} className="py-1.5 pr-3 align-top">{c}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </article>
        )}
      </Panel>
    </div>
  )
}

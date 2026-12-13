'use client'

import { Eye, FileUp, Trash2, UploadCloud } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { DemoBadge, EvidenceStatusBadge } from '@/components/app/badges'
import { ConfirmDialog } from '@/components/app/confirm-dialog'
import { EmptyState, Panel } from '@/components/app/page-primitives'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { isBackendConfigured } from '@/lib/api/client'
import { fetchEvidenceText } from '@/lib/api/services'
import { ingestEvidence } from '@/lib/evidence'
import { formatDateTime, formatSize } from '@/lib/format'
import type { InvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import type { EvidenceFile } from '@/lib/types'
import { cn } from '@/lib/utils'

interface Upload {
  key: string
  name: string
  pct: number
  error?: string
}

export function EvidenceTab({ data }: { data: InvestigationData }) {
  const inv = data.investigation!
  const inputRef = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [uploads, setUploads] = useState<Upload[]>([])
  const deleteEvidence = useStore((s) => s.deleteEvidence)
  const tz = useStore((s) => s.settings.timezoneDisplay)

  async function handleFiles(list: FileList | null) {
    if (!list?.length) return
    for (const file of Array.from(list)) {
      const key = `${file.name}-${crypto.randomUUID()}`
      setUploads((u) => [...u, { key, name: file.name, pct: 0 }])
      const result = await ingestEvidence(inv.id, file, (pct) =>
        setUploads((u) => u.map((x) => (x.key === key ? { ...x, pct } : x))),
      )
      if (result.ok) {
        toast.success(file.name, { description: result.message })
        setUploads((u) => u.filter((x) => x.key !== key))
      } else {
        toast.error(`${file.name} rejected`, { description: result.message })
        setUploads((u) => u.map((x) => (x.key === key ? { ...x, pct: 100, error: result.message } : x)))
      }
    }
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Upload evidence" description={isBackendConfigured ? 'CSV, JSON, TXT and LOG files up to 1 MB are parsed into events. PDFs are stored and hashed but not parsed. Files are stored on the case server with chain-of-custody hashes.' : 'CSV, JSON, TXT and LOG files up to 1 MB are parsed into events. PDFs up to 5 MB are stored and hashed but not parsed. Files are kept in this browser only.'}>
        <label
          htmlFor="evidence-input"
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files) }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center transition-colors focus-within:border-violet-bright',
            drag ? 'border-violet-bright bg-violet/10' : 'border-border hover:border-violet/60 hover:bg-violet/5',
          )}
        >
          <UploadCloud className="size-8 text-lavender" aria-hidden="true" />
          <span className="text-sm font-medium">Drop files here or click to browse</span>
          <span className="text-xs text-muted-foreground">.csv · .json · .txt · .log · .pdf</span>
          <input
            ref={inputRef}
            id="evidence-input"
            type="file"
            multiple
            accept=".csv,.json,.txt,.log,.pdf"
            className="sr-only"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </label>

        {uploads.length > 0 && (
          <ul className="flex flex-col gap-3" aria-live="polite">
            {uploads.map((u) => (
              <li key={u.key} className="flex flex-col gap-1.5 rounded-lg border border-border p-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-mono text-xs">{u.name}</span>
                  {u.error ? (
                    <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setUploads((x) => x.filter((y) => y.key !== u.key))}>
                      Dismiss
                    </button>
                  ) : (
                    <span className="text-xs tabular-nums text-muted-foreground">{u.pct}%</span>
                  )}
                </div>
                {u.error ? <p className="text-xs text-alert">{u.error}</p> : <Progress value={u.pct} aria-label={`Uploading ${u.name}`} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Attached evidence" description="SHA-256 hashes are computed on upload to support chain-of-custody checks.">
        {data.evidence.length === 0 ? (
          <EmptyState icon={<FileUp className="size-5" />} title="No evidence attached" description="Uploaded files will appear here with their processing status and hash." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <caption className="sr-only">Evidence files</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">File</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Status</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Events</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Size</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Uploaded</th>
                  <th scope="col" className="py-2 pr-3 font-medium">SHA-256</th>
                  <th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {data.evidence.map((e) => (
                  <tr key={e.id}>
                    <td className="py-3 pr-3">
                      <div className="flex flex-col gap-1">
                        <span className="flex items-center gap-2 font-mono text-xs text-foreground">{e.name}{e.isDemo && <DemoBadge />}</span>
                        {e.statusMessage && <span className="text-xs text-muted-foreground">{e.statusMessage}</span>}
                      </div>
                    </td>
                    <td className="py-3 pr-3"><EvidenceStatusBadge status={e.status} /></td>
                    <td className="py-3 pr-3 text-right tabular-nums">{e.eventCount}</td>
                    <td className="py-3 pr-3 text-right tabular-nums text-muted-foreground">{formatSize(e.size)}</td>
                    <td className="py-3 pr-3 whitespace-nowrap text-muted-foreground">{formatDateTime(e.uploadedAt, tz)}</td>
                    <td className="py-3 pr-3"><code className="font-mono text-xs text-muted-foreground" title={e.sha256}>{e.sha256.slice(0, 16)}…</code></td>
                    <td className="py-3">
                      <div className="flex justify-end gap-1">
                        <RawPreview file={e} />
                        <ConfirmDialog
                          title={`Delete ${e.name}?`}
                          description="The file, its extracted events and any findings that depend on them will be removed. Findings are recalculated automatically."
                          confirmLabel="Delete evidence"
                          onConfirm={() => { deleteEvidence(e.id); toast.success(`${e.name} deleted`) }}
                          trigger={
                            <Button variant="ghost" size="icon" aria-label={`Delete ${e.name}`} className="text-muted-foreground hover:text-alert">
                              <Trash2 className="size-4" />
                            </Button>
                          }
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}

function RawPreview({ file }: { file: EvidenceFile }) {
  const local = useStore((s) => s.rawFiles[file.id])
  const [open, setOpen] = useState(false)
  const [remote, setRemote] = useState<string | undefined>(undefined)
  const [loading, setLoading] = useState(false)
  const raw = local ?? remote

  useEffect(() => {
    if (!open || raw !== undefined || file.type === 'pdf' || !isBackendConfigured) return
    let cancelled = false
    setLoading(true)
    fetchEvidenceText(file.investigationId, file.id)
      .then((text) => {
        if (!cancelled) setRemote(text)
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, raw, file.id, file.type, file.investigationId])

  const lines = raw ? raw.split(/\r?\n/).slice(0, 500) : []
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Preview ${file.name}`} className="text-muted-foreground hover:text-foreground">
            <Eye className="size-4" />
          </Button>
        }
      />
      <DialogContent className="border border-border bg-popover sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">{file.name}</DialogTitle>
          <DialogDescription>
            Raw evidence, shown as plain text. {raw && raw.split(/\r?\n/).length > 500 ? 'First 500 lines.' : ''}
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <p className="text-sm text-muted-foreground" role="status">Loading the original file…</p>
        ) : raw ? (
          <pre className="max-h-[60vh] overflow-auto rounded-lg border border-border bg-background/80 p-3 font-mono text-xs leading-relaxed">
            {lines.map((l, i) => (
              <div key={i} className="flex gap-4">
                <span className="w-8 shrink-0 text-right text-muted-foreground select-none">{i + 1}</span>
                <span className="whitespace-pre-wrap break-all text-foreground">{l}</span>
              </div>
            ))}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">
            {file.type === 'pdf'
              ? 'PDF originals are stored by SHA-256 hash and are not rendered or parsed.'
              : 'Raw content unavailable.'}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}

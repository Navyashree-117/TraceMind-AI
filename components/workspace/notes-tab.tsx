'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Panel } from '@/components/app/page-primitives'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { formatDateTime } from '@/lib/format'
import type { InvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'

export function NotesTab({ data }: { data: InvestigationData }) {
  const inv = data.investigation!
  const update = useStore((s) => s.updateInvestigation)
  const log = useStore((s) => s.log)
  const tz = useStore((s) => s.settings.timezoneDisplay)
  const [notes, setNotes] = useState(inv.notes)
  const dirty = notes !== inv.notes

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Panel title="Investigator notes" description="Free-text notes are included in generated reports.">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            update(inv.id, { notes: notes.slice(0, 5000) })
            log(inv.id, 'updated', 'Investigator notes updated')
            toast.success('Notes saved')
          }}
        >
          <Label htmlFor="case-notes" className="sr-only">Notes</Label>
          <Textarea id="case-notes" rows={14} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} className="font-mono text-sm leading-relaxed" />
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground tabular-nums">{notes.length}/5000</span>
            <div className="flex gap-2">
              {dirty && <Button type="button" variant="ghost" onClick={() => setNotes(inv.notes)}>Discard</Button>}
              <Button type="submit" disabled={!dirty}>Save notes</Button>
            </div>
          </div>
        </form>
      </Panel>

      <Panel title="Activity log" description="Recorded automatically for every change to this case.">
        {data.activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity recorded.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {data.activity.map((a) => (
              <li key={a.id} className="flex gap-3">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-lavender" aria-hidden="true" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm leading-snug text-pretty">{a.message}</span>
                  <span className="font-mono text-xs text-muted-foreground">{a.kind} · {formatDateTime(a.at, tz)}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  )
}

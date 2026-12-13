'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useStore } from '@/lib/store'
import { CATEGORIES, PRIORITIES, type Category, type Priority } from '@/lib/types'
import { selectClass } from './page-primitives'

export function CreateInvestigationDialog({ trigger }: { trigger: React.ReactElement }) {
  const router = useRouter()
  const create = useStore((s) => s.createInvestigation)
  const [open, setOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const description = String(form.get('description') ?? '').trim()
    const next: Record<string, string> = {}
    if (title.length < 3) next.title = 'Enter a title of at least 3 characters.'
    if (title.length > 120) next.title = 'Keep the title under 120 characters.'
    if (description.length > 2000) next.description = 'Keep the description under 2000 characters.'
    setErrors(next)
    if (Object.keys(next).length) return
    setSubmitting(true)
    try {
      const id = await create({
        title,
        description,
        category: form.get('category') as Category,
        priority: form.get('priority') as Priority,
        notes: String(form.get('notes') ?? '').trim().slice(0, 5000),
      })
      setOpen(false)
      toast.success(`${id} created`, { description: 'Upload evidence to begin analysis.' })
      router.push(`/investigations/${id}?tab=evidence`)
    } catch (error) {
      toast.error('The investigation could not be created.', {
        description: error instanceof Error ? error.message : 'The server could not be reached.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setErrors({}) }}>
      <DialogTrigger render={trigger} />
      <DialogContent className="border border-border bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-2xl">New investigation</DialogTitle>
          <DialogDescription>A case ID is assigned automatically. You can attach evidence on the next screen.</DialogDescription>
        </DialogHeader>
        <form id="create-investigation" onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-title">Title</Label>
            <Input
              id="inv-title"
              name="title"
              required
              maxLength={120}
              placeholder="e.g. Suspicious mailbox forwarding rule"
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? 'inv-title-error' : undefined}
            />
            {errors.title && <p id="inv-title-error" className="text-xs text-alert">{errors.title}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-description">Description</Label>
            <Textarea
              id="inv-description"
              name="description"
              rows={3}
              maxLength={2000}
              placeholder="What prompted the investigation?"
              aria-invalid={!!errors.description}
            />
            {errors.description && <p className="text-xs text-alert">{errors.description}</p>}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-category">Category</Label>
              <select id="inv-category" name="category" defaultValue="Suspicious Login" className={selectClass}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="inv-priority">Priority</Label>
              <select id="inv-priority" name="priority" defaultValue="Medium" className={selectClass}>
                {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="inv-notes">Initial notes <span className="text-muted-foreground">(optional)</span></Label>
            <Textarea id="inv-notes" name="notes" rows={2} maxLength={5000} />
          </div>
        </form>
        <DialogFooter className="border-t border-border bg-transparent">
          <Button variant="outline" type="button" onClick={() => setOpen(false)} disabled={submitting}>Cancel</Button>
          <Button type="submit" form="create-investigation" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create investigation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

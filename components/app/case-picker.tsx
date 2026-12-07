'use client'

import { FolderPlus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useStore } from '@/lib/store'
import { CreateInvestigationDialog } from './create-investigation-dialog'
import { EmptyState, selectClass } from './page-primitives'

export function useSelectedCase() {
  const params = useSearchParams()
  const ownerId = useStore((s) => s.ownerId)
  const all = useStore((s) => s.investigations)
  const investigations = all.filter((i) => i.ownerId === ownerId)
  const requested = params.get('case')
  const selected = investigations.find((i) => i.id === requested) ?? investigations[0]
  return { investigations, caseId: selected?.id }
}

export function CasePicker({ value, label = 'Investigation' }: { value: string | undefined; label?: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const ownerId = useStore((s) => s.ownerId)
  const investigations = useStore((s) => s.investigations).filter((i) => i.ownerId === ownerId)

  return (
    <label className="flex flex-col gap-1.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:gap-2">
      <span>{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) => {
          const next = new URLSearchParams(params)
          next.set('case', e.target.value)
          router.replace(`${pathname}?${next}`, { scroll: false })
        }}
        className={`${selectClass} max-w-xs`}
      >
        {investigations.map((i) => (
          <option key={i.id} value={i.id}>
            {i.id} — {i.title}
          </option>
        ))}
      </select>
    </label>
  )
}

export function NoInvestigations({ what }: { what: string }) {
  return (
    <EmptyState
      icon={<FolderPlus className="size-5" aria-hidden="true" />}
      title="No investigations yet"
      description={`Your workspace is empty. Create an investigation to start working with ${what}.`}
      action={
        <CreateInvestigationDialog
          trigger={
            <Button>
              <Plus className="size-4" aria-hidden="true" /> Create new investigation
            </Button>
          }
        />
      }
    />
  )
}

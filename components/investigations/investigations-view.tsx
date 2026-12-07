'use client'

import { FolderOpen, Plus, Search, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DemoBadge, PriorityBadge, StatusBadge } from '@/components/app/badges'
import { ConfirmDialog } from '@/components/app/confirm-dialog'
import { CreateInvestigationDialog } from '@/components/app/create-investigation-dialog'
import { EmptyState, LoadingBlock, PageContainer, PageHeader, Panel, selectClass } from '@/components/app/page-primitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDate, relativeTime } from '@/lib/format'
import { useAllFindings, useHydrated } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import { CATEGORIES, PRIORITIES, STATUSES } from '@/lib/types'

const PRIORITY_ORDER = { Low: 0, Medium: 1, High: 2, Critical: 3 }

export function InvestigationsView() {
  const hydrated = useHydrated()
  const investigations = useStore((s) => s.investigations)
  const evidence = useStore((s) => s.evidence)
  const remove = useStore((s) => s.deleteInvestigation)
  const findings = useAllFindings()
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [priority, setPriority] = useState('all')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('updated')

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return investigations
      .filter((i) => (status === 'all' || i.status === status) && (priority === 'all' || i.priority === priority) && (category === 'all' || i.category === category))
      .filter((i) => !q || `${i.id} ${i.title} ${i.description}`.toLowerCase().includes(q))
      .sort((a, b) => {
        if (sort === 'priority') return PRIORITY_ORDER[b.priority] - PRIORITY_ORDER[a.priority]
        if (sort === 'created') return b.createdAt.localeCompare(a.createdAt)
        if (sort === 'title') return a.title.localeCompare(b.title)
        return b.updatedAt.localeCompare(a.updatedAt)
      })
  }, [investigations, query, status, priority, category, sort])

  const newButton = (
    <CreateInvestigationDialog
      trigger={
        <Button className="h-9 gap-1.5 px-3">
          <Plus className="size-4" aria-hidden="true" /> New investigation
        </Button>
      }
    />
  )

  const filtersActive = query || status !== 'all' || priority !== 'all' || category !== 'all'

  return (
    <PageContainer>
      <PageHeader eyebrow="Case management" title="Investigations" description="Search, filter and open cases. Deleting a case also deletes its evidence, findings and reports." actions={newButton} />

      <Panel>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by case ID, title or description"
              aria-label="Search investigations"
              className="h-9 pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectClass}>
              <option value="all">All statuses</option>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <select aria-label="Filter by priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={selectClass}>
              <option value="all">All priorities</option>
              {PRIORITIES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className={selectClass}>
              <option value="all">All categories</option>
              {CATEGORIES.map((s) => <option key={s}>{s}</option>)}
            </select>
            <select aria-label="Sort investigations" value={sort} onChange={(e) => setSort(e.target.value)} className={selectClass}>
              <option value="updated">Last modified</option>
              <option value="created">Newest</option>
              <option value="priority">Priority</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>
        </div>

        {!hydrated ? (
          <LoadingBlock label="Loading investigations…" />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<FolderOpen className="size-5" />}
            title={filtersActive ? 'No matching investigations' : 'No investigations yet'}
            description={filtersActive ? 'Adjust the search or filters to see more cases.' : 'Create your first case to begin attaching evidence.'}
            action={filtersActive ? <Button variant="outline" onClick={() => { setQuery(''); setStatus('all'); setPriority('all'); setCategory('all') }}>Clear filters</Button> : newButton}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <caption className="sr-only">Investigations</caption>
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">Case</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Category</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Priority</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Status</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Evidence</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Findings</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Created</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Modified</th>
                  <th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {rows.map((inv) => (
                  <tr key={inv.id} className="transition-colors hover:bg-accent/40">
                    <td className="py-3 pr-3">
                      <Link href={`/investigations/${inv.id}`} className="flex flex-col gap-0.5 hover:text-lavender">
                        <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">{inv.id}{inv.isDemo && <DemoBadge />}</span>
                        <span className="font-medium text-foreground">{inv.title}</span>
                      </Link>
                    </td>
                    <td className="py-3 pr-3 text-muted-foreground">{inv.category}</td>
                    <td className="py-3 pr-3"><PriorityBadge priority={inv.priority} /></td>
                    <td className="py-3 pr-3"><StatusBadge status={inv.status} /></td>
                    <td className="py-3 pr-3 text-right tabular-nums">{evidence.filter((e) => e.investigationId === inv.id).length}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{findings.filter((f) => f.investigationId === inv.id).length}</td>
                    <td className="py-3 pr-3 text-muted-foreground">{formatDate(inv.createdAt)}</td>
                    <td className="py-3 pr-3 text-muted-foreground">{relativeTime(inv.updatedAt)}</td>
                    <td className="py-3 text-right">
                      <ConfirmDialog
                        title={`Delete ${inv.id}?`}
                        description="This permanently deletes the investigation, its evidence files, extracted events, findings and reports from this browser."
                        confirmLabel="Delete investigation"
                        onConfirm={() => { remove(inv.id); toast.success(`${inv.id} deleted`) }}
                        trigger={
                          <Button variant="ghost" size="icon" aria-label={`Delete ${inv.id}`} className="text-muted-foreground hover:text-alert">
                            <Trash2 className="size-4" />
                          </Button>
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </PageContainer>
  )
}

'use client'

import '@xyflow/react/dist/style.css'
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { Laptop, Network, Share2, ShieldAlert, FileText, User, Globe, KeyRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EmptyState, Panel } from '@/components/app/page-primitives'
import { formatDateTime } from '@/lib/format'
import { ENTITY_LABELS, neighbors, type EntityType, type GraphEntity } from '@/lib/graph'
import type { InvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

const TYPE_ORDER: EntityType[] = ['evidence', 'account', 'session', 'ip', 'device', 'network', 'finding']
const ICONS: Record<EntityType, React.ComponentType<{ className?: string }>> = {
  evidence: FileText,
  account: User,
  session: KeyRound,
  ip: Globe,
  device: Laptop,
  network: Network,
  finding: ShieldAlert,
}

type EntityNodeData = { entity: GraphEntity; dimmed: boolean; active: boolean }

function EntityNode({ data }: NodeProps<Node<EntityNodeData>>) {
  const { entity, dimmed, active } = data
  const Icon = ICONS[entity.type]
  return (
    <div
      className={cn(
        'flex w-48 items-center gap-2 rounded-lg border px-2.5 py-2 text-left shadow-sm transition-opacity',
        entity.flagged ? 'border-alert/60 bg-alert/10' : 'border-border bg-card',
        active && 'ring-2 ring-violet-bright',
        dimmed && 'opacity-25',
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-0 !bg-lavender" />
      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', entity.flagged ? 'bg-alert/20 text-alert' : 'bg-violet/20 text-lavender')}>
        <Icon className="size-3.5" />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-mono text-xs text-foreground">{entity.label}</span>
        <span className="truncate text-[11px] text-muted-foreground">{entity.sublabel ?? ENTITY_LABELS[entity.type]}</span>
      </span>
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-0 !bg-lavender" />
    </div>
  )
}

const nodeTypes = { entity: EntityNode }

export function ConnectionsTab({ data }: { data: InvestigationData }) {
  const tz = useStore((s) => s.settings.timezoneDisplay)
  const [hidden, setHidden] = useState<Set<EntityType>>(new Set(['session', 'network']))
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)

  const benign = useMemo(() => new Set(data.findings.filter((f) => data.reviews[f.id] === 'benign').map((f) => `finding:${f.id}`)), [data.findings, data.reviews])

  const { nodes, edges, visible } = useMemo(() => {
    let ents = data.graph.entities.filter((e) => !hidden.has(e.type) && !benign.has(e.id))
    if (flaggedOnly) {
      const flagged = new Set(ents.filter((e) => e.flagged).map((e) => e.id))
      const keep = new Set(flagged)
      for (const id of flagged) for (const n of neighbors(id, data.graph.links)) keep.add(n)
      ents = ents.filter((e) => keep.has(e.id))
    }
    const ids = new Set(ents.map((e) => e.id))
    const links = data.graph.links.filter((l) => ids.has(l.source) && ids.has(l.target))
    const focus = selected && ids.has(selected) ? new Set([selected, ...neighbors(selected, links)]) : null

    const columns = TYPE_ORDER.filter((t) => ents.some((e) => e.type === t))
    const nodes: Node<EntityNodeData>[] = []
    for (const [ci, type] of columns.entries()) {
      const col = ents.filter((e) => e.type === type)
      col.forEach((entity, ri) => {
        nodes.push({
          id: entity.id,
          type: 'entity',
          position: { x: ci * 260, y: ri * 72 - (col.length * 72) / 2 },
          data: { entity, dimmed: !!focus && !focus.has(entity.id), active: entity.id === selected },
        })
      })
    }
    const edges: Edge[] = links.map((l) => {
      const lit = focus ? focus.has(l.source) && focus.has(l.target) && (l.source === selected || l.target === selected) : false
      return {
        id: l.id,
        source: l.source,
        target: l.target,
        label: lit ? l.label : undefined,
        animated: lit,
        style: { stroke: lit ? 'var(--violet-bright)' : 'var(--border)', strokeWidth: lit ? 2 : 1, opacity: focus && !lit ? 0.2 : 1 },
        labelStyle: { fill: 'var(--foreground)', fontSize: 10 },
        labelBgStyle: { fill: 'var(--card)' },
        markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12, color: lit ? 'var(--violet-bright)' : 'var(--border)' },
      }
    })
    return { nodes, edges, visible: ents }
  }, [data.graph, hidden, flaggedOnly, selected, benign])

  if (data.graph.entities.length === 0) {
    return (
      <Panel>
        <EmptyState icon={<Share2 className="size-5" />} title="No connections yet" description="The graph links accounts, IPs, devices and evidence once events are extracted." />
      </Panel>
    )
  }

  const entity = data.graph.entities.find((e) => e.id === selected)
  const entityLinks = entity ? data.graph.links.filter((l) => l.source === entity.id || l.target === entity.id) : []
  const entityEvents = entity ? data.events.filter((e) => entity.eventIds.includes(e.id)).slice(0, 12) : []
  const byId = new Map(data.graph.entities.map((e) => [e.id, e]))

  const toggle = (t: EntityType) =>
    setHidden((h) => {
      const next = new Set(h)
      if (next.has(t)) next.delete(t)
      else next.add(t)
      return next
    })

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <Panel
        className="xl:col-span-2"
        title="Connection graph"
        description={`${visible.length} of ${data.graph.entities.length} entities. Red nodes are linked to active findings. Select a node to trace its links.`}
      >
        <fieldset className="flex flex-wrap items-center gap-2">
          <legend className="sr-only">Visible entity types</legend>
          {TYPE_ORDER.map((t) => {
            const on = !hidden.has(t)
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t)}
                className={cn('rounded-full border px-2.5 py-1 text-xs transition-colors', on ? 'border-violet/60 bg-violet/15 text-foreground' : 'border-border text-muted-foreground hover:text-foreground')}
              >
                {ENTITY_LABELS[t]}
              </button>
            )
          })}
          <button
            type="button"
            aria-pressed={flaggedOnly}
            onClick={() => setFlaggedOnly((v) => !v)}
            className={cn('rounded-full border px-2.5 py-1 text-xs transition-colors sm:ml-auto', flaggedOnly ? 'border-alert/60 bg-alert/15 text-alert' : 'border-border text-muted-foreground hover:text-foreground')}
          >
            Flagged neighbourhood only
          </button>
        </fieldset>
        <div className="h-[560px] overflow-hidden rounded-xl border border-border bg-background/60" aria-label="Entity connection graph">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodeClick={(_, n) => setSelected((s) => (s === n.id ? null : n.id))}
            onPaneClick={() => setSelected(null)}
            nodesConnectable={false}
            fitView
            fitViewOptions={{ padding: 0.15 }}
            minZoom={0.2}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="var(--hairline)" gap={24} />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </Panel>

      <Panel title="Entity detail" className="h-fit xl:sticky xl:top-20">
        {!entity ? (
          <p className="text-sm text-muted-foreground">Select a node in the graph to inspect its relationships and supporting events.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{ENTITY_LABELS[entity.type]}</span>
              <span className="font-mono text-sm break-all text-foreground">{entity.label}</span>
              {entity.flagged && <span className="text-xs text-alert">Linked to {entity.findingIds.length} finding{entity.findingIds.length === 1 ? '' : 's'}</span>}
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Relationships ({entityLinks.length})</h3>
              <ul className="flex max-h-48 flex-col gap-1 overflow-y-auto">
                {entityLinks.map((l) => {
                  const other = byId.get(l.source === entity.id ? l.target : l.source)
                  if (!other) return null
                  return (
                    <li key={l.id}>
                      <button type="button" onClick={() => setSelected(other.id)} className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent/50">
                        <span className="truncate font-mono">{other.label}</span>
                        <span className="shrink-0 text-muted-foreground">{l.label}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">Supporting events ({entity.eventIds.length})</h3>
              <ul className="flex flex-col gap-2">
                {entityEvents.map((e) => (
                  <li key={e.id} className="flex flex-col gap-0.5 text-xs">
                    <span className="font-mono text-muted-foreground">{formatDateTime(e.timestamp, tz)}</span>
                    <span className="leading-snug text-foreground">{e.description}</span>
                  </li>
                ))}
              </ul>
              {entity.eventIds.length > entityEvents.length && (
                <p className="text-xs text-muted-foreground">+{entity.eventIds.length - entityEvents.length} more in the timeline.</p>
              )}
            </div>
          </div>
        )}
      </Panel>
    </div>
  )
}

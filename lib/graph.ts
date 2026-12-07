import type { EvidenceEvent, EvidenceFile, Finding } from './types'

export type EntityType = 'ip' | 'account' | 'device' | 'session' | 'network' | 'evidence' | 'finding'

export interface GraphEntity {
  id: string
  type: EntityType
  label: string
  sublabel?: string
  eventIds: string[]
  evidenceIds: string[]
  flagged: boolean
  findingIds: string[]
}

export interface GraphLink {
  id: string
  source: string
  target: string
  label: string
  eventIds: string[]
}

export const ENTITY_LABELS: Record<EntityType, string> = {
  ip: 'IP address',
  account: 'User account',
  device: 'Device',
  session: 'Login session',
  network: 'Network event',
  evidence: 'Evidence file',
  finding: 'Suspicious activity',
}

const NETWORK_TYPES = /^(network_transfer|vpn_connect|vpn_disconnect|connection|dns_query|firewall)/

export function buildGraph(events: EvidenceEvent[], evidence: EvidenceFile[], findings: Finding[]) {
  const entities = new Map<string, GraphEntity>()
  const links = new Map<string, GraphLink>()

  const flaggedKeys = new Map<string, string[]>()
  for (const f of findings) {
    if (f.severity === 'High' || f.severity === 'Critical') {
      const key = `${f.entityType}:${f.entity}`
      flaggedKeys.set(key, [...(flaggedKeys.get(key) ?? []), f.id])
    }
  }

  const upsert = (id: string, type: EntityType, label: string, e?: EvidenceEvent, sublabel?: string) => {
    let node = entities.get(id)
    if (!node) {
      const findingIds = flaggedKeys.get(id) ?? []
      node = { id, type, label, sublabel, eventIds: [], evidenceIds: [], flagged: findingIds.length > 0, findingIds }
      entities.set(id, node)
    }
    if (e) {
      if (!node.eventIds.includes(e.id)) node.eventIds.push(e.id)
      if (!node.evidenceIds.includes(e.evidenceId)) node.evidenceIds.push(e.evidenceId)
    }
    return node
  }

  const link = (a: string, b: string, label: string, e?: EvidenceEvent) => {
    if (a === b) return
    const id = `${a}->${b}`
    const existing = links.get(id)
    if (existing) {
      if (e && !existing.eventIds.includes(e.id)) existing.eventIds.push(e.id)
      return
    }
    links.set(id, { id, source: a, target: b, label, eventIds: e ? [e.id] : [] })
  }

  const fileById = new Map(evidence.map((f) => [f.id, f]))

  for (const e of events) {
    const file = fileById.get(e.evidenceId)
    const fileId = `evidence:${e.evidenceId}`
    if (file) upsert(fileId, 'evidence', file.name, e, `${file.type.toUpperCase()} evidence`)

    const account = e.username ? upsert(`account:${e.username}`, 'account', e.username, e) : null
    const ip = e.sourceIp ? upsert(`ip:${e.sourceIp}`, 'ip', e.sourceIp, e) : null
    const device = e.device ? upsert(`device:${e.device}`, 'device', e.device, e) : null

    let anchor: GraphEntity | null = null
    const isSession = /^(login|logon|sign_?in)$/.test(e.eventType) && e.status === 'success'
    if (isSession) {
      anchor = upsert(`session:${e.id}`, 'session', `Session ${e.id}`, e, new Date(e.timestamp).toISOString().slice(0, 16).replace('T', ' '))
    } else if (NETWORK_TYPES.test(e.eventType)) {
      anchor = upsert(`network:${e.id}`, 'network', e.eventType.replace(/_/g, ' '), e, e.id)
    }

    if (account && ip) link(account.id, ip.id, 'connected from', e)
    if (account && device) link(account.id, device.id, 'used device', e)
    if (ip && device && !account) link(ip.id, device.id, 'observed on', e)
    if (anchor) {
      if (account) link(anchor.id, account.id, 'by account', e)
      if (ip) link(anchor.id, ip.id, 'from IP', e)
      if (device) link(anchor.id, device.id, 'on device', e)
      if (file) link(fileId, anchor.id, 'recorded in', e)
    } else if (file) {
      const target = account ?? ip ?? device
      if (target) link(fileId, target.id, 'references', e)
    }
  }

  for (const f of findings) {
    const entityId = `${f.entityType}:${f.entity}`
    if (!entities.has(entityId)) continue
    const node: GraphEntity = {
      id: `finding:${f.id}`,
      type: 'finding',
      label: f.title,
      sublabel: `${f.severity} severity`,
      eventIds: f.eventIds,
      evidenceIds: f.evidenceIds,
      flagged: true,
      findingIds: [f.id],
    }
    entities.set(node.id, node)
    link(node.id, entityId, 'flags')
  }

  return { entities: [...entities.values()], links: [...links.values()] }
}

export function neighbors(id: string, links: GraphLink[]) {
  const out = new Set<string>()
  for (const l of links) {
    if (l.source === id) out.add(l.target)
    if (l.target === id) out.add(l.source)
  }
  return out
}

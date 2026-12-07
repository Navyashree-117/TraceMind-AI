import type { EvidenceEvent, EvidenceFileType, LoginStatus } from './types'

export const ALLOWED_TYPES: EvidenceFileType[] = ['csv', 'txt', 'json', 'log', 'pdf']
export const MAX_TEXT_BYTES = 1024 * 1024
export const MAX_PDF_BYTES = 5 * 1024 * 1024

export type ParsedEvent = Omit<EvidenceEvent, 'id' | 'investigationId' | 'evidenceId'>

const FIELD_ALIASES: Record<string, string[]> = {
  timestamp: ['timestamp', 'time', 'datetime', 'date', 'ts', '@timestamp', 'event_time'],
  username: ['username', 'user', 'account', 'user_name', 'login', 'principal'],
  sourceIp: ['source_ip', 'src_ip', 'sourceip', 'src', 'ip', 'client_ip', 'remote_addr'],
  destIp: ['dest_ip', 'dst_ip', 'destination_ip', 'dst', 'dest', 'destination'],
  device: ['device', 'host', 'hostname', 'computer', 'workstation', 'endpoint'],
  eventType: ['event_type', 'event', 'action', 'type', 'activity'],
  status: ['status', 'result', 'outcome', 'login_status'],
  description: ['description', 'message', 'msg', 'details', 'detail'],
  bytes: ['bytes', 'bytes_out', 'size', 'bytes_sent'],
}

const IPV4 = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g
const ISO_TS = /\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?/
const SYSLOG_TS = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})\b/

export function getFileType(name: string): EvidenceFileType | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return (ALLOWED_TYPES as string[]).includes(ext) ? (ext as EvidenceFileType) : null
}

export function validateFile(file: { name: string; size: number }): string | null {
  const type = getFileType(file.name)
  if (!type) return 'Unsupported file type. Allowed: CSV, TXT, JSON, LOG, PDF.'
  if (file.size === 0) return 'File is empty.'
  const limit = type === 'pdf' ? MAX_PDF_BYTES : MAX_TEXT_BYTES
  if (file.size > limit) {
    return `File exceeds the ${type === 'pdf' ? '5 MB' : '1 MB'} limit for ${type.toUpperCase()} evidence.`
  }
  return null
}

export function looksBinary(text: string): boolean {
  return text.slice(0, 4096).includes('\u0000')
}

export function normalizeTimestamp(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') {
    const ms = value < 1e12 ? value * 1000 : value
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  const raw = String(value).trim()
  const iso = raw.match(ISO_TS)?.[0]
  if (iso) {
    const hasZone = /Z|[+-]\d{2}:?\d{2}$/.test(iso)
    const d = new Date(hasZone ? iso.replace(' ', 'T') : `${iso.replace(' ', 'T')}Z`)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  const sys = raw.match(SYSLOG_TS)
  if (sys) {
    const year = new Date().getUTCFullYear()
    const d = new Date(`${sys[1]} ${sys[2]} ${year} ${sys[3]} UTC`)
    return Number.isNaN(d.getTime()) ? null : d.toISOString()
  }
  return null
}

function normalizeStatus(value: unknown): LoginStatus | undefined {
  if (value === undefined || value === null) return undefined
  const v = String(value).toLowerCase()
  if (/(fail|denied|invalid|reject|error|blocked)/.test(v)) return 'failure'
  if (/(success|ok|accepted|allow|granted|passed)/.test(v)) return 'success'
  return undefined
}

function normalizeEventType(value: unknown, context: string): string {
  const v = String(value ?? '').toLowerCase().trim().replace(/[\s-]+/g, '_')
  if (v) return v
  const c = context.toLowerCase()
  if (/(login|logon|sign[- ]?in|auth)/.test(c)) return 'login'
  if (/logout|logoff/.test(c)) return 'logout'
  if (/(transfer|upload|download|bytes)/.test(c)) return 'network_transfer'
  return 'event'
}

function pick(record: Record<string, unknown>, field: string): unknown {
  const keys = Object.keys(record)
  for (const alias of FIELD_ALIASES[field]) {
    const key = keys.find((k) => k.toLowerCase().trim() === alias)
    if (key !== undefined && record[key] !== '' && record[key] !== undefined) return record[key]
  }
  return undefined
}

function recordToEvent(record: Record<string, unknown>, lineNumber: number): ParsedEvent | null {
  const timestamp = normalizeTimestamp(pick(record, 'timestamp'))
  if (!timestamp) return null
  const context = Object.values(record).join(' ')
  const str = (v: unknown) => (v === undefined || v === null ? undefined : String(v).trim() || undefined)
  const bytesRaw = pick(record, 'bytes')
  const bytes = bytesRaw !== undefined ? Number(bytesRaw) : undefined
  const eventType = normalizeEventType(pick(record, 'eventType'), context)
  return {
    lineNumber,
    timestamp,
    eventType,
    username: str(pick(record, 'username')),
    sourceIp: str(pick(record, 'sourceIp')),
    destIp: str(pick(record, 'destIp')),
    device: str(pick(record, 'device')),
    status: normalizeStatus(pick(record, 'status')),
    bytes: bytes !== undefined && Number.isFinite(bytes) ? bytes : undefined,
    description: str(pick(record, 'description')) ?? eventType.replace(/_/g, ' '),
  }
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"'
        i++
      } else quoted = !quoted
    } else if (ch === ',' && !quoted) {
      out.push(current)
      current = ''
    } else current += ch
  }
  out.push(current)
  return out.map((c) => c.trim())
}

function parseCsv(text: string): ParsedEvent[] {
  const lines = text.split(/\r?\n/)
  const headerIndex = lines.findIndex((l) => l.trim().length > 0)
  if (headerIndex === -1) return []
  const headers = splitCsvLine(lines[headerIndex])
  const events: ParsedEvent[] = []
  for (let i = headerIndex + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue
    const cells = splitCsvLine(lines[i])
    const record: Record<string, unknown> = {}
    headers.forEach((h, idx) => (record[h] = cells[idx]))
    const event = recordToEvent(record, i + 1)
    if (event) events.push(event)
  }
  return events
}

function parseJson(text: string): ParsedEvent[] {
  let records: unknown[] = []
  try {
    const parsed = JSON.parse(text)
    if (Array.isArray(parsed)) records = parsed
    else if (parsed && typeof parsed === 'object') {
      const list = Object.values(parsed).find(Array.isArray)
      records = list ?? [parsed]
    }
  } catch {
    records = text
      .split(/\r?\n/)
      .filter((l) => l.trim())
      .map((l) => {
        try {
          return JSON.parse(l)
        } catch {
          return null
        }
      })
  }
  return records
    .map((r, i) =>
      r && typeof r === 'object' ? recordToEvent(r as Record<string, unknown>, i + 1) : null,
    )
    .filter((e): e is ParsedEvent => e !== null)
}

function parseLines(text: string): ParsedEvent[] {
  const events: ParsedEvent[] = []
  text.split(/\r?\n/).forEach((line, idx) => {
    if (!line.trim()) return
    const timestamp = normalizeTimestamp(line)
    if (!timestamp) return
    const record: Record<string, unknown> = { timestamp }
    for (const m of line.matchAll(/(\w+)=("([^"]*)"|\S+)/g)) {
      record[m[1]] = m[3] ?? m[2]
    }
    const ips = line.match(IPV4) ?? []
    if (!pick(record, 'sourceIp') && ips[0]) record.src = ips[0]
    if (!pick(record, 'destIp') && ips[1]) record.dst = ips[1]
    if (!pick(record, 'status')) {
      const s = normalizeStatus(line)
      if (s && /(login|logon|auth|sign)/i.test(line)) record.status = s
    }
    if (!pick(record, 'description')) {
      record.msg = line.replace(ISO_TS, '').replace(SYSLOG_TS, '').trim().slice(0, 200)
    }
    const event = recordToEvent(record, idx + 1)
    if (event) events.push(event)
  })
  return events
}

export function parseEvidence(text: string, type: EvidenceFileType): ParsedEvent[] {
  switch (type) {
    case 'csv':
      return parseCsv(text)
    case 'json':
      return parseJson(text)
    case 'log':
    case 'txt':
      return parseLines(text)
    default:
      return []
  }
}

export async function sha256(text: string | ArrayBuffer): Promise<string> {
  const data = typeof text === 'string' ? new TextEncoder().encode(text) : new Uint8Array(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

'use client'

import { detectAnomalies } from './analysis'
import { ApiError, isBackendConfigured } from './api/client'
import { evidenceApi } from './api/services'
import { getFileType, looksBinary, parseEvidence, sha256, validateFile } from './parsers'
import { DEMO_FILES, DEMO_INVESTIGATION } from './sample-data'
import { INITIAL_STATE, useStore } from './store'
import type { EvidenceEvent, EvidenceFile, EvidenceFileType } from './types'

const uid = () => Math.random().toString(36).slice(2, 10)

function nextEventNumber(investigationId: string) {
  const events = useStore.getState().events.filter((e) => e.investigationId === investigationId)
  return events.reduce((max, e) => Math.max(max, Number(e.id.replace('EVT-', '')) || 0), 0) + 1
}

function toEvents(investigationId: string, evidenceId: string, text: string, type: EvidenceFileType): EvidenceEvent[] {
  const start = nextEventNumber(investigationId)
  return parseEvidence(text, type).map((p, i) => ({
    ...p,
    id: `EVT-${String(start + i).padStart(4, '0')}`,
    investigationId,
    evidenceId,
  }))
}

function readFile(file: File, asText: boolean, onProgress: (pct: number) => void) {
  return new Promise<string | ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.onload = () => resolve(reader.result as string | ArrayBuffer)
    if (asText) reader.readAsText(file)
    else reader.readAsArrayBuffer(file)
  })
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function ingestEvidence(
  investigationId: string,
  file: File,
  onProgress: (pct: number) => void,
): Promise<{ ok: boolean; message: string }> {
  const error = validateFile(file)
  if (error) return { ok: false, message: error }

  if (isBackendConfigured) {
    // The server stores the original immutably, hashes it, and parses it into events.
    onProgress(10)
    try {
      const record = await evidenceApi.upload(investigationId, file)
      onProgress(100)
      const state = useStore.getState()
      state.addEvidence(record)
      // Mirrors the server rule; also bumps `updatedAt` so the case sorts to the top.
      const current = state.investigations.find((item) => item.id === investigationId)
      state.updateInvestigation(
        investigationId,
        current?.status === 'New' ? { status: 'In Progress' } : {},
      )
      return {
        ok: record.status !== 'failed',
        message: record.statusMessage ?? `${record.eventCount} timestamped events extracted.`,
      }
    } catch (uploadError) {
      onProgress(100)
      return {
        ok: false,
        message:
          uploadError instanceof ApiError
            ? uploadError.message
            : 'Upload failed. Check your connection and try again.',
      }
    }
  }

  const type = getFileType(file.name)!
  const store = useStore.getState()

  const content = await readFile(file, type !== 'pdf', onProgress)
  if (typeof content === 'string' && looksBinary(content)) {
    return { ok: false, message: 'File contains binary data and was rejected. Only plain-text evidence is parsed.' }
  }
  const hash = await sha256(content)
  const duplicate = store.evidence.find((e) => e.investigationId === investigationId && e.sha256 === hash)
  if (duplicate) return { ok: false, message: `Identical file already attached as ${duplicate.name}.` }

  const record: EvidenceFile = {
    id: `EV-${uid().toUpperCase()}`,
    investigationId,
    name: file.name,
    type,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    status: 'processing',
    sha256: hash,
    eventCount: 0,
  }

  if (type === 'pdf') {
    store.addEvidence({
      ...record,
      status: 'stored',
      statusMessage: 'Registered with SHA-256 hash. PDF content extraction requires the backend parser and has not been performed.',
    })
    store.log(investigationId, 'evidence', `${file.name} registered (PDF, not parsed)`)
    store.updateInvestigation(investigationId, {})
    return { ok: true, message: `${file.name} registered. PDF content was not analysed.` }
  }

  store.addEvidence(record, content as string)
  await pause(600)
  try {
    const events = toEvents(investigationId, record.id, content as string, type)
    useStore.getState().addEvents(events)
    useStore.getState().updateEvidence(record.id, {
      status: events.length ? 'processed' : 'no-events',
      eventCount: events.length,
      statusMessage: events.length
        ? `${events.length} timestamped events extracted.`
        : 'No timestamped records could be extracted. Original file preserved for manual review.',
    })
    const s = useStore.getState()
    s.log(investigationId, 'evidence', `${file.name} processed — ${events.length} events extracted`)
    if (events.length) {
      const findings = detectAnomalies(investigationId, s.events.filter((e) => e.investigationId === investigationId))
      s.log(investigationId, 'analysis', `Rule-based analysis re-run — ${findings.length} findings`)
    }
    const inv = s.investigations.find((i) => i.id === investigationId)
    s.updateInvestigation(investigationId, inv?.status === 'New' ? { status: 'In Progress' } : {})
    return {
      ok: true,
      message: events.length ? `${file.name}: ${events.length} events extracted.` : `${file.name} stored; no structured events found.`,
    }
  } catch {
    useStore.getState().updateEvidence(record.id, { status: 'failed', statusMessage: 'Parsing failed. Original file preserved.' })
    return { ok: false, message: `${file.name} could not be parsed. The original was preserved.` }
  }
}

export async function seedDemo(reset = false) {
  const store = useStore.getState()
  if (reset) store.replaceAll({ ...INITIAL_STATE, ownerId: store.ownerId, settings: store.settings })
  else {
    useStore.setState((s) => ({
      investigations: s.investigations.filter((i) => i.id !== DEMO_INVESTIGATION.id),
      evidence: s.evidence.filter((e) => e.investigationId !== DEMO_INVESTIGATION.id),
      events: s.events.filter((e) => e.investigationId !== DEMO_INVESTIGATION.id),
      reports: s.reports.filter((r) => r.investigationId !== DEMO_INVESTIGATION.id),
      activity: s.activity.filter((a) => a.investigationId !== DEMO_INVESTIGATION.id),
    }))
  }
  const id = DEMO_INVESTIGATION.id
  useStore.setState((s) => ({ investigations: [...s.investigations, { ...DEMO_INVESTIGATION }] }))
  useStore.getState().log(id, 'created', `Investigation “${DEMO_INVESTIGATION.title}” created`, DEMO_INVESTIGATION.createdAt)

  for (const f of DEMO_FILES) {
    const evidenceId = `EV-DEMO-${f.name.split(/[._]/)[0].toUpperCase()}`
    const record: EvidenceFile = {
      id: evidenceId,
      investigationId: id,
      name: f.name,
      type: f.type,
      size: new TextEncoder().encode(f.content).length,
      uploadedAt: f.uploadedAt,
      status: 'processed',
      sha256: await sha256(f.content),
      eventCount: 0,
      isDemo: true,
    }
    useStore.getState().addEvidence(record, f.content)
    const events = toEvents(id, evidenceId, f.content, f.type)
    useStore.getState().addEvents(events)
    useStore.getState().updateEvidence(evidenceId, { eventCount: events.length, statusMessage: `${events.length} timestamped events extracted.` })
    useStore.getState().log(id, 'evidence', `${f.name} processed — ${events.length} events extracted`, f.uploadedAt)
  }
  const findings = detectAnomalies(id, useStore.getState().events.filter((e) => e.investigationId === id))
  useStore.getState().log(id, 'analysis', `Rule-based analysis run — ${findings.length} findings`, '2026-03-14T09:48:00.000Z')
  useStore.setState((s) => ({
    seeded: true,
    activity: [...s.activity].sort((a, b) => b.at.localeCompare(a.at)),
  }))
}

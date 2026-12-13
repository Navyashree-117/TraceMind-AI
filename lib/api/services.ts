/**
 * Backend service contract. Every function maps 1:1 to a REST endpoint the backend is
 * expected to implement. The backend must scope every query to the authenticated
 * session user and return 404 (not 403) for investigations owned by someone else.
 *
 * Until NEXT_PUBLIC_API_BASE_URL is set, the UI runs on the local per-user cache in
 * lib/store.ts and these functions are not called.
 */
import type { AssistantAnswer } from '../assistant'
import type {
  ChatMessage,
  EvidenceEvent,
  EvidenceFile,
  Finding,
  FindingClassification,
  Investigation,
  Report,
  ReportType,
} from '../types'
import type { GraphEntity, GraphLink } from '../graph'
import type { NewInvestigationInput } from '../store'
import { ApiError, API_BASE_URL, apiFetch } from './client'

const enc = encodeURIComponent

export const investigationsApi = {
  list: () => apiFetch<Investigation[]>('/api/investigations'),
  get: (id: string) => apiFetch<Investigation>(`/api/investigations/${enc(id)}`),
  create: (input: NewInvestigationInput) => apiFetch<Investigation>('/api/investigations', { method: 'POST', json: input }),
  update: (id: string, patch: Partial<Investigation>) =>
    apiFetch<Investigation>(`/api/investigations/${enc(id)}`, { method: 'PATCH', json: patch }),
  remove: (id: string) => apiFetch<void>(`/api/investigations/${enc(id)}`, { method: 'DELETE' }),
}

export const evidenceApi = {
  list: (investigationId: string) => apiFetch<EvidenceFile[]>(`/api/investigations/${enc(investigationId)}/evidence`),
  /** Multipart upload. The backend stores the original immutably and returns its SHA-256. */
  upload: (investigationId: string, file: File) => {
    const body = new FormData()
    body.append('file', file)
    return apiFetch<EvidenceFile>(`/api/investigations/${enc(investigationId)}/evidence`, { method: 'POST', body })
  },
  remove: (investigationId: string, evidenceId: string) =>
    apiFetch<void>(`/api/investigations/${enc(investigationId)}/evidence/${enc(evidenceId)}`, { method: 'DELETE' }),
  events: (investigationId: string) => apiFetch<EvidenceEvent[]>(`/api/investigations/${enc(investigationId)}/events`),
}

/**
 * The stored original, returned as text. Uses the authenticated session cookie, so
 * it must stay same-origin or share a cookie domain with the app.
 */
export async function fetchEvidenceText(investigationId: string, evidenceId: string): Promise<string> {
  const res = await fetch(
    `${API_BASE_URL}/api/investigations/${enc(investigationId)}/evidence/${enc(evidenceId)}/content`,
    { credentials: 'include' },
  )
  if (!res.ok) throw new ApiError(`Could not load the original file (${res.status})`, res.status)
  return res.text()
}

export const analysisApi = {
  findings: (investigationId: string) => apiFetch<Finding[]>(`/api/investigations/${enc(investigationId)}/findings`),
  classify: (investigationId: string, findingId: string, classification: FindingClassification) =>
    apiFetch<void>(`/api/investigations/${enc(investigationId)}/findings/${enc(findingId)}`, {
      method: 'PATCH',
      json: { classification },
    }),
  graph: (investigationId: string) =>
    apiFetch<{ entities: GraphEntity[]; links: GraphLink[] }>(`/api/investigations/${enc(investigationId)}/graph`),
  timeline: (investigationId: string, params: Record<string, string> = {}) =>
    apiFetch<EvidenceEvent[]>(`/api/investigations/${enc(investigationId)}/timeline?${new URLSearchParams(params)}`),
}

export const assistantApi = {
  history: (investigationId: string) => apiFetch<ChatMessage[]>(`/api/investigations/${enc(investigationId)}/ai/messages`),
  /** The backend runs retrieval over this case's evidence and calls the LLM server-side. */
  ask: (investigationId: string, question: string) =>
    apiFetch<{ message: ChatMessage; answer: AssistantAnswer }>(`/api/investigations/${enc(investigationId)}/ai/messages`, {
      method: 'POST',
      json: { question },
    }),
  clear: (investigationId: string) =>
    apiFetch<void>(`/api/investigations/${enc(investigationId)}/ai/messages`, { method: 'DELETE' }),
}

export const reportsApi = {
  list: (investigationId: string) => apiFetch<Report[]>(`/api/investigations/${enc(investigationId)}/reports`),
  create: (investigationId: string, type: ReportType) =>
    apiFetch<Report>(`/api/investigations/${enc(investigationId)}/reports`, { method: 'POST', json: { type } }),
  pdfUrl: (investigationId: string, reportId: string) => `/api/investigations/${enc(investigationId)}/reports/${enc(reportId)}/pdf`,
  remove: (investigationId: string, reportId: string) =>
    apiFetch<void>(`/api/investigations/${enc(investigationId)}/reports/${enc(reportId)}`, { method: 'DELETE' }),
}

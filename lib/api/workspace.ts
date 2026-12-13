import type {
  ActivityEntry,
  ChatMessage,
  EvidenceEvent,
  EvidenceFile,
  FindingClassification,
  Investigation,
  Report,
  UserSettings,
} from '../types'
import { apiFetch } from './client'

/**
 * Snapshot returned by `GET /api/workspace`. One request hydrates the whole local
 * cache so the existing UI keeps computing findings/graphs client-side.
 */
export interface WorkspaceSnapshot {
  ownerId: string
  seeded: boolean
  investigations: Investigation[]
  evidence: EvidenceFile[]
  events: EvidenceEvent[]
  rawFiles: Record<string, string>
  reviews: Record<string, FindingClassification>
  reports: Report[]
  activity: ActivityEntry[]
  conversations: Record<string, ChatMessage[]>
  settings: UserSettings
  notificationsReadAt: string
}

export const workspaceApi = {
  get: () => apiFetch<WorkspaceSnapshot>('/api/workspace'),
  activity: (limit = 50) => apiFetch<ActivityEntry[]>(`/api/activity?limit=${limit}`),
  settings: {
    get: () => apiFetch<UserSettings>('/api/settings'),
    update: (patch: Partial<UserSettings>) =>
      apiFetch<UserSettings>('/api/settings', { method: 'PATCH', json: patch }),
  },
  markNotificationsRead: () => apiFetch<void>('/api/notifications/read', { method: 'POST' }),
}

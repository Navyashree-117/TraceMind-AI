'use client'

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import type {
  ActivityEntry,
  ActivityKind,
  AuthUser,
  Category,
  ChatMessage,
  EvidenceEvent,
  EvidenceFile,
  FindingClassification,
  Investigation,
  InvestigationStatus,
  Priority,
  Report,
  ReportType,
  UserSettings,
} from './types'

export interface NewInvestigationInput {
  title: string
  description: string
  category: Category
  priority: Priority
  notes: string
}

interface State {
  ownerId: string | null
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

interface Actions {
  createInvestigation: (input: NewInvestigationInput) => string
  updateInvestigation: (id: string, patch: Partial<Omit<Investigation, 'id' | 'createdAt' | 'ownerId'>>) => void
  setStatus: (id: string, status: InvestigationStatus) => void
  deleteInvestigation: (id: string) => void
  addEvidence: (file: EvidenceFile, raw?: string) => void
  updateEvidence: (id: string, patch: Partial<EvidenceFile>) => void
  addEvents: (events: EvidenceEvent[]) => void
  deleteEvidence: (id: string) => void
  setReview: (findingId: string, investigationId: string, value: FindingClassification, label: string) => void
  addReport: (investigationId: string, type: ReportType) => Report
  deleteReport: (id: string) => void
  log: (investigationId: string, kind: ActivityKind, message: string, at?: string) => void
  appendMessages: (investigationId: string, messages: ChatMessage[]) => void
  clearConversation: (investigationId: string) => void
  updateSettings: (patch: Partial<UserSettings>) => void
  markNotificationsRead: () => void
  replaceAll: (state: Partial<State>) => void
}

export const DEFAULT_SETTINGS: UserSettings = {
  name: '',
  email: '',
  role: 'Investigator',
  organisation: '',
  timezoneDisplay: 'UTC',
  notifyHighSeverity: true,
  notifyEvidenceProcessed: true,
  notifyReportReady: true,
  reduceMotion: false,
  backgroundIntensity: 'standard',
}

export const INITIAL_STATE: State = {
  ownerId: null,
  seeded: false,
  investigations: [],
  evidence: [],
  events: [],
  rawFiles: {},
  reviews: {},
  reports: [],
  activity: [],
  conversations: {},
  settings: DEFAULT_SETTINGS,
  notificationsReadAt: new Date(0).toISOString(),
}

const uid = () => Math.random().toString(36).slice(2, 10)
const now = () => new Date().toISOString()

/**
 * Local cache only. Each user's workspace is written under its own key; nothing is
 * persisted while no user is active, so switching accounts can never leak or
 * overwrite another workspace. The backend remains the source of truth once connected.
 */
let activeOwner: string | null = null
const workspaceKey = (userId: string) => `tracemind:workspace:${userId}`

const safeStorage = createJSONStorage(() => ({
  getItem: (k: string) => (activeOwner ? localStorage.getItem(k) : null),
  setItem: (k: string, v: string) => {
    if (!activeOwner || k !== workspaceKey(activeOwner)) return
    try {
      localStorage.setItem(k, v)
    } catch {
      window.dispatchEvent(new CustomEvent('tracemind:storage-full'))
    }
  },
  removeItem: (k: string) => localStorage.removeItem(k),
}))

export const useStore = create<State & Actions>()(
  persist(
    (set, get) => ({
      ...INITIAL_STATE,

      createInvestigation: (input) => {
        const ownerId = get().ownerId
        if (!ownerId) throw new Error('No authenticated workspace')
        const year = new Date().getUTCFullYear()
        const seq =
          get()
            .investigations.filter((i) => i.id.startsWith(`TM-${year}-`))
            .reduce((max, i) => Math.max(max, Number(i.id.split('-')[2]) || 0), 0) + 1
        const id = `TM-${year}-${String(seq).padStart(4, '0')}`
        const ts = now()
        const inv: Investigation = { ...input, id, ownerId, status: 'New', createdAt: ts, updatedAt: ts }
        set((s) => ({ investigations: [inv, ...s.investigations] }))
        get().log(id, 'created', `Investigation “${input.title}” created`)
        return id
      },

      updateInvestigation: (id, patch) =>
        set((s) => ({
          investigations: s.investigations.map((i) => (i.id === id ? { ...i, ...patch, updatedAt: now() } : i)),
        })),

      setStatus: (id, status) => {
        get().updateInvestigation(id, { status })
        get().log(id, 'updated', `Status changed to ${status}`)
      },

      deleteInvestigation: (id) =>
        set((s) => {
          const evidenceIds = new Set(s.evidence.filter((e) => e.investigationId === id).map((e) => e.id))
          const rawFiles = { ...s.rawFiles }
          evidenceIds.forEach((eid) => delete rawFiles[eid])
          const conversations = { ...s.conversations }
          delete conversations[id]
          return {
            investigations: s.investigations.filter((i) => i.id !== id),
            evidence: s.evidence.filter((e) => e.investigationId !== id),
            events: s.events.filter((e) => e.investigationId !== id),
            reports: s.reports.filter((r) => r.investigationId !== id),
            activity: s.activity.filter((a) => a.investigationId !== id),
            rawFiles,
            conversations,
          }
        }),

      addEvidence: (file, raw) =>
        set((s) => ({
          evidence: [...s.evidence, file],
          rawFiles: raw !== undefined ? { ...s.rawFiles, [file.id]: raw } : s.rawFiles,
        })),

      updateEvidence: (id, patch) =>
        set((s) => ({ evidence: s.evidence.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),

      addEvents: (events) => set((s) => ({ events: [...s.events, ...events] })),

      deleteEvidence: (id) =>
        set((s) => {
          const rawFiles = { ...s.rawFiles }
          delete rawFiles[id]
          return {
            evidence: s.evidence.filter((e) => e.id !== id),
            events: s.events.filter((e) => e.evidenceId !== id),
            rawFiles,
          }
        }),

      setReview: (findingId, investigationId, value, label) => {
        set((s) => ({ reviews: { ...s.reviews, [findingId]: value } }))
        get().log(investigationId, 'review', `Finding “${label}” classified as ${value.replace(/-/g, ' ')}`)
        get().updateInvestigation(investigationId, {})
      },

      addReport: (investigationId, type) => {
        const report: Report = { id: `RPT-${uid().toUpperCase()}`, investigationId, type, createdAt: now(), status: 'Generated' }
        set((s) => ({ reports: [report, ...s.reports] }))
        get().log(investigationId, 'report', `${type} generated`)
        return report
      },

      deleteReport: (id) => set((s) => ({ reports: s.reports.filter((r) => r.id !== id) })),

      log: (investigationId, kind, message, at) =>
        set((s) => ({
          activity: [{ id: uid(), investigationId, kind, message, at: at ?? now() }, ...s.activity].slice(0, 300),
        })),

      appendMessages: (investigationId, messages) =>
        set((s) => ({
          conversations: {
            ...s.conversations,
            [investigationId]: [...(s.conversations[investigationId] ?? []), ...messages].slice(-100),
          },
        })),

      clearConversation: (investigationId) =>
        set((s) => {
          const conversations = { ...s.conversations }
          delete conversations[investigationId]
          return { conversations }
        }),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      markNotificationsRead: () => set({ notificationsReadAt: now() }),
      replaceAll: (state) => set(state),
    }),
    {
      name: 'tracemind:workspace:none',
      storage: safeStorage,
      skipHydration: true,
      partialize: (s) => ({
        ownerId: s.ownerId,
        seeded: s.seeded,
        investigations: s.investigations,
        evidence: s.evidence,
        events: s.events,
        rawFiles: s.rawFiles,
        reviews: s.reviews,
        reports: s.reports,
        activity: s.activity,
        conversations: s.conversations,
        settings: s.settings,
        notificationsReadAt: s.notificationsReadAt,
      }),
    },
  ),
)

/** Loads the isolated workspace for a user (or clears it on sign-out). */
export async function switchWorkspace(user: AuthUser | null) {
  activeOwner = null
  useStore.setState({ ...INITIAL_STATE })
  if (!user) {
    useStore.persist.setOptions({ name: 'tracemind:workspace:none' })
    return
  }
  useStore.persist.setOptions({ name: workspaceKey(user.id) })
  activeOwner = user.id
  await useStore.persist.rehydrate()

  const s = useStore.getState()
  const owned = new Set(s.investigations.filter((i) => i.ownerId === user.id).map((i) => i.id))
  useStore.setState({
    ownerId: user.id,
    investigations: s.investigations.filter((i) => owned.has(i.id)),
    evidence: s.evidence.filter((e) => owned.has(e.investigationId)),
    events: s.events.filter((e) => owned.has(e.investigationId)),
    reports: s.reports.filter((r) => owned.has(r.investigationId)),
    activity: s.activity.filter((a) => owned.has(a.investigationId)),
    settings: {
      ...DEFAULT_SETTINGS,
      ...s.settings,
      name: s.settings.name || user.name,
      email: user.email,
    },
  })
}

export function clearWorkspaceCache(userId: string) {
  localStorage.removeItem(workspaceKey(userId))
}

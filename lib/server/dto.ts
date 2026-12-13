import type {
  ActivityEntry as PrismaActivity,
  ChatMessage as PrismaChat,
  EvidenceEvent as PrismaEvent,
  EvidenceFile as PrismaEvidence,
  Investigation as PrismaInvestigation,
  Report as PrismaReport,
  User as PrismaUser,
  UserSettings as PrismaSettings,
} from '@prisma/client'
import type {
  ActivityEntry,
  AuthUser,
  Category,
  ChatMessage,
  EvidenceEvent,
  EvidenceFile,
  EvidenceFileType,
  EvidenceStatus,
  FindingClassification,
  Investigation,
  InvestigationStatus,
  LoginStatus,
  Priority,
  Report,
  ReportType,
  UserSettings,
} from '@/lib/types'

export const toAuthUser = (user: PrismaUser): AuthUser => ({
  id: user.id,
  name: user.name,
  email: user.email,
  ...(user.isDemo ? { isDemo: true } : {}),
})

export const toInvestigation = (row: PrismaInvestigation): Investigation => ({
  id: row.id,
  ownerId: row.ownerId,
  title: row.title,
  description: row.description,
  category: row.category as Category,
  priority: row.priority as Priority,
  status: row.status as InvestigationStatus,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  ...(row.isDemo ? { isDemo: true } : {}),
})

export const toEvidence = (row: PrismaEvidence): EvidenceFile => ({
  id: row.id,
  investigationId: row.investigationId,
  name: row.name,
  type: row.type as EvidenceFileType,
  size: row.size,
  uploadedAt: row.uploadedAt.toISOString(),
  status: row.status as EvidenceStatus,
  sha256: row.sha256,
  eventCount: row.eventCount,
  ...(row.statusMessage ? { statusMessage: row.statusMessage } : {}),
})

export const toEvent = (row: PrismaEvent): EvidenceEvent => ({
  id: row.id,
  investigationId: row.investigationId,
  evidenceId: row.evidenceId,
  lineNumber: row.lineNumber,
  timestamp: row.timestamp.toISOString(),
  eventType: row.eventType,
  ...(row.username ? { username: row.username } : {}),
  ...(row.sourceIp ? { sourceIp: row.sourceIp } : {}),
  ...(row.destIp ? { destIp: row.destIp } : {}),
  ...(row.device ? { device: row.device } : {}),
  ...(row.status ? { status: row.status as LoginStatus } : {}),
  ...(row.bytes !== null ? { bytes: Number(row.bytes) } : {}),
  description: row.description,
})

export const toReport = (row: PrismaReport): Report => ({
  id: row.id,
  investigationId: row.investigationId,
  type: row.type as ReportType,
  createdAt: row.createdAt.toISOString(),
  status: 'Generated',
})

export const toActivity = (row: PrismaActivity): ActivityEntry => ({
  id: row.id,
  investigationId: row.investigationId,
  kind: row.kind as ActivityEntry['kind'],
  message: row.message,
  at: row.at.toISOString(),
})

export const toChatMessage = (row: PrismaChat): ChatMessage => ({
  id: row.id,
  role: row.role as ChatMessage['role'],
  text: row.text,
  at: row.at.toISOString(),
  ...(row.answer ? { answer: row.answer as unknown as ChatMessage['answer'] } : {}),
})

export const toSettings = (user: PrismaUser, row: PrismaSettings | null): UserSettings => ({
  name: user.name,
  email: user.email,
  role: user.role || 'Investigator',
  organisation: user.organisation,
  timezoneDisplay: (row?.timezoneDisplay as 'UTC' | 'Local') ?? 'UTC',
  notifyHighSeverity: row?.notifyHighSeverity ?? true,
  notifyEvidenceProcessed: row?.notifyEvidenceProcessed ?? true,
  notifyReportReady: row?.notifyReportReady ?? true,
  reduceMotion: row?.reduceMotion ?? false,
  backgroundIntensity: (row?.backgroundIntensity as 'standard' | 'subtle') ?? 'standard',
})

export const reviewsToMap = (rows: { findingId: string; classification: string }[]): Record<string, FindingClassification> =>
  Object.fromEntries(rows.map((row) => [row.findingId, row.classification as FindingClassification]))

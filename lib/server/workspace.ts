import type { User } from '@prisma/client'
import type {
  ActivityEntry,
  ChatMessage,
  EvidenceEvent,
  EvidenceFile,
  FindingClassification,
  Investigation,
  Report,
  UserSettings,
} from '@/lib/types'
import { prisma } from './db'
import {
  reviewsToMap,
  toActivity,
  toChatMessage,
  toEvent,
  toEvidence,
  toInvestigation,
  toReport,
  toSettings,
} from './dto'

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

/**
 * One request hydrates the browser cache. Scoped exclusively to the session user;
 * events are included because the existing UI computes findings/graphs client-side.
 */
export async function buildWorkspaceSnapshot(user: User): Promise<WorkspaceSnapshot> {
  const ownerId = user.id
  const [settings, investigations, evidence, events, reviews, reports, activity, conversations] =
    await Promise.all([
      prisma.userSettings.findUnique({ where: { userId: ownerId } }),
      prisma.investigation.findMany({ where: { ownerId }, orderBy: { updatedAt: 'desc' } }),
      prisma.evidenceFile.findMany({
        where: { investigation: { ownerId } },
        orderBy: { uploadedAt: 'asc' },
      }),
      prisma.evidenceEvent.findMany({
        where: { investigation: { ownerId } },
        orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
      }),
      prisma.findingReview.findMany({ where: { investigation: { ownerId } } }),
      prisma.report.findMany({
        where: { investigation: { ownerId } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.activityEntry.findMany({
        where: { investigation: { ownerId } },
        orderBy: { at: 'desc' },
        take: 300,
      }),
      prisma.conversation.findMany({
        where: { investigation: { ownerId } },
        include: { messages: { orderBy: { at: 'asc' } } },
      }),
    ])

  const conversationMap: Record<string, ChatMessage[]> = {}
  for (const conversation of conversations) {
    conversationMap[conversation.investigationId] = conversation.messages.map(toChatMessage)
  }

  return {
    ownerId,
    seeded: true,
    investigations: investigations.map(toInvestigation),
    evidence: evidence.map(toEvidence),
    events: events.map(toEvent),
    rawFiles: {},
    reviews: reviewsToMap(reviews),
    reports: reports.map(toReport),
    activity: activity.map(toActivity),
    conversations: conversationMap,
    settings: toSettings(user, settings),
    notificationsReadAt: user.notificationsReadAt.toISOString(),
  }
}

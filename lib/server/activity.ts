import type { Prisma } from '@prisma/client'
import { prisma } from './db'

type Db = Prisma.TransactionClient | typeof prisma

export type ActivityKind = 'created' | 'updated' | 'evidence' | 'analysis' | 'review' | 'report'

export async function logActivity(
  db: Db,
  entry: {
    investigationId: string
    actorId?: string | null
    kind: ActivityKind
    message: string
    at?: Date
  },
) {
  await db.activityEntry.create({
    data: {
      investigationId: entry.investigationId,
      actorId: entry.actorId ?? null,
      kind: entry.kind,
      message: entry.message,
      at: entry.at ?? new Date(),
    },
  })
}

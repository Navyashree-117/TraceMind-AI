import { createHash, randomBytes } from 'node:crypto'
import type { Prisma } from '@prisma/client'

export const randomToken = () => randomBytes(32).toString('base64url')
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
export const newEvidenceId = () => `EV-${randomBytes(4).toString('hex').toUpperCase()}`
export const newReportId = () => `RPT-${randomBytes(4).toString('hex').toUpperCase()}`

/** Atomically allocates the next TM-YYYY-NNNN case number. */
export async function nextInvestigationId(tx: Prisma.TransactionClient): Promise<string> {
  const year = new Date().getUTCFullYear()
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "InvestigationSequence" ("year", "value")
    VALUES (${year}, 1)
    ON CONFLICT ("year")
    DO UPDATE SET "value" = "InvestigationSequence"."value" + 1
    RETURNING "value"
  `
  const value = Number(rows[0]?.value ?? 1)
  return `TM-${year}-${String(value).padStart(4, '0')}`
}

/** Reserves a contiguous block of per-case event IDs (EVT-0001…). */
export async function takeEventSeq(
  tx: Prisma.TransactionClient,
  investigationId: string,
  count: number,
): Promise<number> {
  if (count <= 0) return 1
  const row = await tx.investigation.update({
    where: { id: investigationId },
    data: { nextEventSeq: { increment: count } },
    select: { nextEventSeq: true },
  })
  return row.nextEventSeq - count
}

export const eventId = (seq: number) => `EVT-${String(seq).padStart(4, '0')}`

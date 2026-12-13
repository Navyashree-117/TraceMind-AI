import { prisma } from './db'
import { AppError } from './errors'

/**
 * Fixed-window rate limiting backed by Postgres, so it works on serverless
 * hosts without Redis. Keys are hashed by the caller when they contain PII.
 */
export async function consume(key: string, limit: number, windowSeconds: number) {
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000
  const windowStart = new Date(bucket)
  const row = await prisma.rateLimit.upsert({
    where: { key_windowStart: { key, windowStart } },
    create: { key, windowStart, count: 1 },
    update: { count: { increment: 1 } },
    select: { count: true },
  })
  if (row.count > limit) {
    throw new AppError('Too many requests. Try again later.', 429, 'rate_limited')
  }
}

export async function rateLimit(key: string, limit: number, windowSeconds = 900) {
  await consume(key, limit, windowSeconds)
}

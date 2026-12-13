import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { forbidden, json, route } from '@/lib/server/errors'
import { config } from '@/lib/server/env'
import { purgeExpiredDemoUsers } from '@/lib/server/seed-demo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return route(async () => {
    const secret = config.cronSecret
    if (secret) {
      const auth = req.headers.get('authorization')
      const query = req.nextUrl.searchParams.get('secret')
      if (auth !== `Bearer ${secret}` && query !== secret) throw forbidden()
    } else if (config.isProd) {
      throw forbidden()
    }

    const now = new Date()
    const [sessions, tokens, limits] = await Promise.all([
      prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
      prisma.passwordResetToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: new Date(now.getTime() - 7 * 86_400_000) } }, { usedAt: { not: null } }] },
      }),
      prisma.rateLimit.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - 2 * 86_400_000) } } }),
    ])
    await purgeExpiredDemoUsers()

    return json({
      ok: true,
      sessionsDeleted: sessions.count,
      resetTokensDeleted: tokens.count,
      rateLimitsDeleted: limits.count,
    })
  })
}

import type { NextRequest } from 'next/server'
import { config } from '@/lib/server/env'
import { prisma } from '@/lib/server/db'
import { noContent, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin } from '@/lib/server/auth'
import { clientIp } from '@/lib/server/session'
import { hashToken, randomToken } from '@/lib/server/ids'
import { rateLimit } from '@/lib/server/rate-limit'
import { resetRequestSchema } from '@/lib/server/validation'
import { sendPasswordResetEmail } from '@/lib/server/email'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Always answers 204 so the endpoint cannot be used to enumerate accounts. */
export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    await rateLimit(`reset:ip:${clientIp(req)}`, 10, 3600)
    const body = resetRequestSchema.parse(await readJson(req))

    const user = await prisma.user.findUnique({ where: { email: body.email } })
    if (user && !user.isDemo) {
      const token = randomToken()
      await prisma.$transaction([
        prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
        prisma.passwordResetToken.create({
          data: {
            tokenHash: hashToken(token),
            userId: user.id,
            expiresAt: new Date(Date.now() + 30 * 60_000),
          },
        }),
      ])
      const resetUrl = `${config.appUrl}/reset-password?token=${encodeURIComponent(token)}`
      await sendPasswordResetEmail(user.email, resetUrl).catch((error) =>
        console.error('[auth] reset email failed', error),
      )
    }

    return noContent()
  })
}

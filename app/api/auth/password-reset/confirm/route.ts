import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { AppError, noContent, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin } from '@/lib/server/auth'
import { clientIp } from '@/lib/server/session'
import { hashPassword } from '@/lib/server/passwords'
import { hashToken } from '@/lib/server/ids'
import { rateLimit } from '@/lib/server/rate-limit'
import { resetConfirmSchema } from '@/lib/server/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    await rateLimit(`reset-confirm:ip:${clientIp(req)}`, 20, 3600)
    const body = resetConfirmSchema.parse(await readJson(req))

    const token = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(body.token) },
    })
    if (!token || token.usedAt || token.expiresAt.getTime() <= Date.now()) {
      throw new AppError('This reset link is invalid or has expired.', 400, 'invalid_reset_token')
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: token.userId },
        data: { passwordHash: await hashPassword(body.password) },
      }),
      prisma.passwordResetToken.update({ where: { id: token.id }, data: { usedAt: new Date() } }),
      prisma.session.deleteMany({ where: { userId: token.userId } }),
    ])

    return noContent()
  })
}

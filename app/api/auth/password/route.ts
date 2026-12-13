import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { AppError, noContent, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin } from '@/lib/server/auth'
import { requireUser, revokeSessionsExcept } from '@/lib/server/session'
import { hashPassword, verifyPassword } from '@/lib/server/passwords'
import { rateLimit } from '@/lib/server/rate-limit'
import { clientIp } from '@/lib/server/session'
import { changePasswordSchema } from '@/lib/server/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    if (user.isDemo) throw new AppError('The demo account has no password.', 403, 'demo_read_only')
    await rateLimit(`password:ip:${clientIp(req)}`, 10, 3600)

    const body = changePasswordSchema.parse(await readJson(req))
    const ok = await verifyPassword(body.current, user.passwordHash)
    if (!ok) throw new AppError('Current password is incorrect.', 401, 'invalid_credentials')

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(body.next) },
    })
    await revokeSessionsExcept(user.id, req)
    return noContent()
  })
}

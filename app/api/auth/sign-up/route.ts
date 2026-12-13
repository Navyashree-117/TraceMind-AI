import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { AppError, json, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore } from '@/lib/server/auth'
import { attachSessionCookie, clientIp, createSession } from '@/lib/server/session'
import { hashPassword } from '@/lib/server/passwords'
import { rateLimit } from '@/lib/server/rate-limit'
import { signUpSchema } from '@/lib/server/validation'
import { toAuthUser } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    await rateLimit(`signup:ip:${clientIp(req)}`, 20)
    const body = signUpSchema.parse(await readJson(req))

    const existing = await prisma.user.findUnique({ where: { email: body.email } })
    if (existing) throw new AppError('An account with this email already exists.', 409, 'email_taken')

    const user = await prisma.user.create({
      data: {
        email: body.email,
        name: body.name,
        passwordHash: await hashPassword(body.password),
        settings: { create: {} },
      },
    })

    const session = await createSession(user.id, req)
    const res = json(toAuthUser(user), { status: 201 })
    attachSessionCookie(res, session.token, session.expiresAt)
    return noStore(res)
  })
}

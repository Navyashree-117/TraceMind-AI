import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, readJson, route, AppError } from '@/lib/server/errors'
import { assertSameOrigin, noStore } from '@/lib/server/auth'
import { clientIp, createSession, attachSessionCookie } from '@/lib/server/session'
import { hashPassword, verifyPassword } from '@/lib/server/passwords'
import { rateLimit } from '@/lib/server/rate-limit'
import { signInSchema } from '@/lib/server/validation'
import { toAuthUser } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

let dummyHash: Promise<string> | null = null
const getDummyHash = () => (dummyHash ??= hashPassword('trace-mind-dummy-password'))

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    const body = signInSchema.parse(await readJson(req))
    const ip = clientIp(req)
    const emailKey = createHash('sha256').update(body.email).digest('hex').slice(0, 32)
    await rateLimit(`signin:ip:${ip}`, 10)
    await rateLimit(`signin:email:${emailKey}`, 10)

    const user = await prisma.user.findUnique({ where: { email: body.email } })
    const ok = user
      ? await verifyPassword(body.password, user.passwordHash)
      : await verifyPassword(body.password, await getDummyHash())

    if (!user || !ok) {
      throw new AppError('Incorrect email or password.', 401, 'invalid_credentials')
    }

    const session = await createSession(user.id, req)
    const res = json(toAuthUser(user))
    attachSessionCookie(res, session.token, session.expiresAt)
    return noStore(res)
  })
}

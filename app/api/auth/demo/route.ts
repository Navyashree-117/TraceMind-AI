import type { NextRequest } from 'next/server'
import { json, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore } from '@/lib/server/auth'
import { attachSessionCookie, clientIp, createSession } from '@/lib/server/session'
import { rateLimit } from '@/lib/server/rate-limit'
import { seedDemoWorkspace } from '@/lib/server/seed-demo'
import { toAuthUser } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    // Demo seeding writes a full case; limit abuse on free tiers.
    await rateLimit(`demo:ip:${clientIp(req)}`, 4, 3600)
    const user = await seedDemoWorkspace()
    const session = await createSession(user.id, req)
    const res = json(toAuthUser(user), { status: 201 })
    attachSessionCookie(res, session.token, session.expiresAt)
    return noStore(res)
  })
}

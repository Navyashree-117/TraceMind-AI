import type { NextRequest } from 'next/server'
import { noContent, route } from '@/lib/server/errors'
import { assertSameOrigin } from '@/lib/server/auth'
import { clearSessionCookie, revokeSession } from '@/lib/server/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    await revokeSession(req)
    const res = noContent()
    clearSessionCookie(res)
    return res
  })
}

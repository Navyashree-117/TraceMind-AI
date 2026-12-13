import type { NextRequest } from 'next/server'
import { json, noContent, route } from '@/lib/server/errors'
import { noStore } from '@/lib/server/auth'
import { requireUser, revokeSession } from '@/lib/server/session'
import { clearSessionCookie } from '@/lib/server/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return route(async () => {
    const user = await requireUser(req)
    return noStore(
      json({
        id: user.id,
        name: user.name,
        email: user.email,
        ...(user.isDemo ? { isDemo: true } : {}),
      }),
    )
  })
}

export async function DELETE(req: NextRequest) {
  return route(async () => {
    await revokeSession(req)
    const res = noContent()
    clearSessionCookie(res)
    return res
  })
}

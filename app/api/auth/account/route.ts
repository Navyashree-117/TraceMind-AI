import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { noContent, route } from '@/lib/server/errors'
import { assertSameOrigin } from '@/lib/server/auth'
import { clearSessionCookie, requireUser } from '@/lib/server/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function DELETE(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    // Cascades sessions, investigations, evidence blobs, events, reviews, reports, chats.
    await prisma.user.delete({ where: { id: user.id } })
    const res = noContent()
    clearSessionCookie(res)
    return res
  })
}

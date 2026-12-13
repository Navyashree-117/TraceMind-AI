import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { noContent, route } from '@/lib/server/errors'
import { assertSameOrigin } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    await prisma.user.update({ where: { id: user.id }, data: { notificationsReadAt: new Date() } })
    return noContent()
  })
}

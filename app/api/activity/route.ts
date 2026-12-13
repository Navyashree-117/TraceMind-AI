import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, route } from '@/lib/server/errors'
import { noStore } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { toActivity } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return route(async () => {
    const user = await requireUser(req)
    const limit = Math.min(Math.max(Number(req.nextUrl.searchParams.get('limit') ?? 50), 1), 200)
    const rows = await prisma.activityEntry.findMany({
      where: { investigation: { ownerId: user.id } },
      orderBy: { at: 'desc' },
      take: limit,
    })
    return noStore(json(rows.map(toActivity)))
  })
}

import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, route } from '@/lib/server/errors'
import { noStore, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { toEvent } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    const rows = await prisma.evidenceEvent.findMany({
      where: { investigationId: id },
      orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
    })
    return noStore(json(rows.map(toEvent)))
  })
}

import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { createInvestigationSchema } from '@/lib/server/validation'
import { nextInvestigationId } from '@/lib/server/ids'
import { logActivity } from '@/lib/server/activity'
import { toInvestigation } from '@/lib/server/dto'
import { rateLimit } from '@/lib/server/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return route(async () => {
    const user = await requireUser(req)
    const rows = await prisma.investigation.findMany({
      where: { ownerId: user.id },
      orderBy: { updatedAt: 'desc' },
    })
    return noStore(json(rows.map(toInvestigation)))
  })
}

export async function POST(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    await rateLimit(`case-create:${user.id}`, 60, 3600)
    const body = createInvestigationSchema.parse(await readJson(req))

    const row = await prisma.$transaction(async (tx) => {
      const id = await nextInvestigationId(tx)
      const created = await tx.investigation.create({
        data: {
          id,
          ownerId: user.id,
          title: body.title,
          description: body.description,
          category: body.category,
          priority: body.priority,
          notes: body.notes,
          status: 'New',
        },
      })
      await logActivity(tx, {
        investigationId: id,
        actorId: user.id,
        kind: 'created',
        message: `Investigation “${body.title}” created`,
      })
      return created
    })

    return noStore(json(toInvestigation(row), { status: 201 }))
  })
}

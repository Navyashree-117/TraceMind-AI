import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, noContent, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { updateInvestigationSchema } from '@/lib/server/validation'
import { logActivity } from '@/lib/server/activity'
import { removeEvidence } from '@/lib/server/storage'
import { toInvestigation } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id } = await params
    const row = await requireInvestigation(id, user.id)
    return noStore(json(toInvestigation(row)))
  })
}

export async function PATCH(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id } = await params
    const existing = await requireInvestigation(id, user.id)
    const body = updateInvestigationSchema.parse(await readJson(req))

    const row = await prisma.investigation.update({ where: { id }, data: body })

    const message =
      body.status && body.status !== existing.status
        ? `Status changed to ${body.status}`
        : body.priority && body.priority !== existing.priority
          ? `Priority changed to ${body.priority}`
          : 'Investigation details updated'
    // An empty patch is used by the client to bump `updatedAt` after an upload; it is not
    // a user action, so it should not pollute the case activity feed.
    if (Object.keys(body).length > 0) {
      await logActivity(prisma, { investigationId: id, actorId: user.id, kind: 'updated', message })
    }

    return noStore(json(toInvestigation(row)))
  })
}

export async function DELETE(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)

    const files = await prisma.evidenceFile.findMany({
      where: { investigationId: id },
      select: { id: true, storageKey: true },
    })
    await prisma.investigation.delete({ where: { id } })
    await Promise.all(files.map((file) => removeEvidence(file.id, file.storageKey)))

    return noContent()
  })
}

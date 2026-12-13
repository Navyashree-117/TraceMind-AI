import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { noContent, notFound, route } from '@/lib/server/errors'
import { assertSameOrigin, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { removeEvidence } from '@/lib/server/storage'
import { logActivity } from '@/lib/server/activity'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string; evidenceId: string }> }

export async function DELETE(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id, evidenceId } = await params
    await requireInvestigation(id, user.id)

    const file = await prisma.evidenceFile.findFirst({ where: { id: evidenceId, investigationId: id } })
    if (!file) throw notFound('Evidence file')

    await prisma.evidenceFile.delete({ where: { id: evidenceId } })
    await removeEvidence(file.id, file.storageKey)
    await prisma.investigation.update({ where: { id }, data: { updatedAt: new Date() } })
    await logActivity(prisma, {
      investigationId: id,
      actorId: user.id,
      kind: 'evidence',
      message: `${file.name} deleted`,
    })

    return noContent()
  })
}

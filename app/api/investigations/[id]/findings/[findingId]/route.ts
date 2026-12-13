import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { noContent, notFound, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { classificationSchema } from '@/lib/server/validation'
import { loadCaseData } from '@/lib/server/case-data'
import { logActivity } from '@/lib/server/activity'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string; findingId: string }> }

export async function PATCH(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id, findingId } = await params
    await requireInvestigation(id, user.id)

    const body = (await readJson(req)) as { classification?: unknown }
    const classification = classificationSchema.parse(body.classification)

    const data = await loadCaseData(id, user.id)
    const finding = data.findings.find((item) => item.id === findingId)
    if (!finding) throw notFound('Finding')

    await prisma.findingReview.upsert({
      where: { investigationId_findingId: { investigationId: id, findingId } },
      create: { investigationId: id, findingId, classification, updatedById: user.id },
      update: { classification, updatedById: user.id },
    })
    await logActivity(prisma, {
      investigationId: id,
      actorId: user.id,
      kind: 'review',
      message: `Finding “${finding.title}” classified as ${classification.replace(/-/g, ' ')}`,
    })
    await prisma.investigation.update({ where: { id }, data: { updatedAt: new Date() } })

    return noContent()
  })
}

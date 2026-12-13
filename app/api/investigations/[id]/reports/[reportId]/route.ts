import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { noContent, notFound, route } from '@/lib/server/errors'
import { assertSameOrigin, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string; reportId: string }> }

export async function DELETE(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id, reportId } = await params
    await requireInvestigation(id, user.id)
    const report = await prisma.report.findFirst({ where: { id: reportId, investigationId: id } })
    if (!report) throw notFound('Report')
    await prisma.report.delete({ where: { id: reportId } })
    return noContent()
  })
}

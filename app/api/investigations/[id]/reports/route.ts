import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { loadCaseData } from '@/lib/server/case-data'
import { buildReport } from '@/lib/report'
import { newReportId } from '@/lib/server/ids'
import { logActivity } from '@/lib/server/activity'
import { toReport } from '@/lib/server/dto'
import { reportTypeSchema } from '@/lib/server/validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    const rows = await prisma.report.findMany({
      where: { investigationId: id },
      orderBy: { createdAt: 'desc' },
    })
    return noStore(json(rows.map(toReport)))
  })
}

export async function POST(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)

    const body = (await readJson(req)) as { type?: unknown }
    const type = reportTypeSchema.parse(body.type)

    const data = await loadCaseData(id, user.id)
    // Freeze the document so a later evidence upload cannot rewrite a finished report.
    const document = buildReport(data, type, new Date().toISOString())
    const row = await prisma.report.create({
      data: {
        id: newReportId(),
        investigationId: id,
        type,
        status: 'Generated',
        snapshot: document as unknown as object,
        generatedById: user.id,
      },
    })
    await logActivity(prisma, {
      investigationId: id,
      actorId: user.id,
      kind: 'report',
      message: `${type} generated`,
    })
    await prisma.investigation.update({ where: { id }, data: { updatedAt: new Date() } })

    return noStore(json(toReport(row), { status: 201 }))
  })
}

import type { NextRequest } from 'next/server'
import { json, route } from '@/lib/server/errors'
import { noStore, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { loadCaseData } from '@/lib/server/case-data'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    const data = await loadCaseData(id, user.id)
    return noStore(json({ entities: data.graph.entities, links: data.graph.links }))
  })
}

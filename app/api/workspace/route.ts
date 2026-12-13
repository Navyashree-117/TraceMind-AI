import type { NextRequest } from 'next/server'
import { json, route } from '@/lib/server/errors'
import { noStore } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { buildWorkspaceSnapshot } from '@/lib/server/workspace'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return route(async () => {
    const user = await requireUser(req)
    const snapshot = await buildWorkspaceSnapshot(user)
    return noStore(json(snapshot))
  })
}

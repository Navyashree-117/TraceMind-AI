import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { profileSchema } from '@/lib/server/validation'
import { toAuthUser } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    const current = await requireUser(req)
    const body = profileSchema.parse(await readJson(req))
    const user = await prisma.user.update({ where: { id: current.id }, data: { name: body.name } })
    return noStore(json(toAuthUser(user)))
  })
}

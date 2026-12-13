import type { NextRequest } from 'next/server'
import { prisma } from '@/lib/server/db'
import { json, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { settingsSchema } from '@/lib/server/validation'
import { toSettings } from '@/lib/server/dto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return route(async () => {
    const user = await requireUser(req)
    const settings = await prisma.userSettings.findUnique({ where: { userId: user.id } })
    return noStore(json(toSettings(user, settings)))
  })
}

export async function PATCH(req: NextRequest) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const body = settingsSchema.parse(await readJson(req))

    const profile: { name?: string; role?: string; organisation?: string } = {}
    if (body.name !== undefined) profile.name = body.name
    if (body.role !== undefined) profile.role = body.role
    if (body.organisation !== undefined) profile.organisation = body.organisation

    const updatedUser =
      Object.keys(profile).length > 0
        ? await prisma.user.update({ where: { id: user.id }, data: profile })
        : user

    const settingsData = {
      ...(body.timezoneDisplay !== undefined ? { timezoneDisplay: body.timezoneDisplay } : {}),
      ...(body.notifyHighSeverity !== undefined ? { notifyHighSeverity: body.notifyHighSeverity } : {}),
      ...(body.notifyEvidenceProcessed !== undefined
        ? { notifyEvidenceProcessed: body.notifyEvidenceProcessed }
        : {}),
      ...(body.notifyReportReady !== undefined ? { notifyReportReady: body.notifyReportReady } : {}),
      ...(body.reduceMotion !== undefined ? { reduceMotion: body.reduceMotion } : {}),
      ...(body.backgroundIntensity !== undefined
        ? { backgroundIntensity: body.backgroundIntensity }
        : {}),
    }

    const settings = await prisma.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...settingsData },
      update: settingsData,
    })

    return noStore(json(toSettings(updatedUser, settings)))
  })
}

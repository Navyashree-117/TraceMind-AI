import type { NextRequest, NextResponse } from 'next/server'
import type { Investigation } from '@prisma/client'
import { config } from './env'
import { forbidden, notFound } from './errors'
import { prisma } from './db'

/** Same-origin CSRF guard. Browser state-changing requests must come from this app. */
export function assertSameOrigin(req: NextRequest) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return
  const origin = req.headers.get('origin')
  if (!origin) return
  const allowed = new Set([new URL(req.url).origin, config.appUrl])
  if (!allowed.has(origin)) throw forbidden()
}

export async function requireInvestigation(id: string, userId: string): Promise<Investigation> {
  const investigation = await prisma.investigation.findFirst({ where: { id, ownerId: userId } })
  if (!investigation) throw notFound('Investigation')
  return investigation
}

export function noStore(res: NextResponse) {
  res.headers.set('Cache-Control', 'no-store, max-age=0')
  return res
}

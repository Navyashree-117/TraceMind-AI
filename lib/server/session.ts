import { createHash, randomBytes } from 'node:crypto'
import type { NextRequest, NextResponse } from 'next/server'
import type { User } from '@prisma/client'
import { config } from './env'
import { prisma } from './db'
import { unauthorized } from './errors'

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export function sessionTokenFrom(req: NextRequest): string | null {
  return req.cookies.get(config.sessionCookie)?.value ?? null
}

export async function createSession(userId: string, req: NextRequest) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 86_400_000)
  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      expiresAt,
      ip: clientIp(req),
      userAgent: req.headers.get('user-agent')?.slice(0, 300) ?? null,
    },
  })
  return { token, expiresAt }
}

export function attachSessionCookie(res: NextResponse, token: string, expiresAt: Date) {
  res.cookies.set({
    name: config.sessionCookie,
    value: token,
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  })
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set({
    name: config.sessionCookie,
    value: '',
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

export async function getSessionUser(req: NextRequest): Promise<User | null> {
  const token = sessionTokenFrom(req)
  if (!token) return null
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  })
  if (!session) return null
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined)
    return null
  }
  // Sliding expiry, written at most once per day to keep serverless DB writes low.
  if (Date.now() - session.lastUsedAt.getTime() > 86_400_000) {
    const expiresAt = new Date(Date.now() + config.sessionTtlDays * 86_400_000)
    await prisma.session
      .update({ where: { id: session.id }, data: { lastUsedAt: new Date(), expiresAt } })
      .catch(() => undefined)
  }
  return session.user
}

export async function requireUser(req: NextRequest): Promise<User> {
  const user = await getSessionUser(req)
  if (!user) throw unauthorized()
  return user
}

export async function revokeSession(req: NextRequest) {
  const token = sessionTokenFrom(req)
  if (!token) return
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } })
}

export async function revokeSessionsExcept(userId: string, req: NextRequest) {
  const token = sessionTokenFrom(req)
  await prisma.session.deleteMany({
    where: {
      userId,
      ...(token ? { NOT: { tokenHash: hashToken(token) } } : {}),
    },
  })
}

export async function revokeAllSessions(userId: string) {
  await prisma.session.deleteMany({ where: { userId } })
}

export function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0]!.trim().slice(0, 60)
  return req.headers.get('x-real-ip')?.slice(0, 60) ?? 'unknown'
}

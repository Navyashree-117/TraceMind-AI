import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/server/db'
import { notFound, route } from '@/lib/server/errors'
import { requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { getEvidence } from '@/lib/server/storage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string; evidenceId: string }> }

const asciiFilename = (name: string) => name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\\r\n]/g, '_')

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id, evidenceId } = await params
    await requireInvestigation(id, user.id)

    const file = await prisma.evidenceFile.findFirst({ where: { id: evidenceId, investigationId: id } })
    if (!file) throw notFound('Evidence file')

    const stored = await getEvidence(file.id, file.storageKey)
    if (!stored) throw notFound('Evidence content')

    const isPdf = file.type === 'pdf'
    return new NextResponse(new Uint8Array(stored.data), {
      status: 200,
      headers: {
        'Content-Type': isPdf ? 'application/pdf' : 'text/plain; charset=utf-8',
        'Content-Disposition': `inline; filename="${asciiFilename(file.name)}"`,
        'Content-Length': String(stored.data.length),
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    })
  })
}

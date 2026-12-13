import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { prisma } from '@/lib/server/db'
import { notFound, route } from '@/lib/server/errors'
import { requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { renderReportPdf } from '@/lib/server/reports-pdf'
import type { ReportDocument } from '@/lib/report'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Params = { params: Promise<{ id: string; reportId: string }> }

const asciiFilename = (value: string) => value.replace(/[^\x20-\x7E]/g, '_').replace(/["\\\r\n]/g, '_')

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id, reportId } = await params
    await requireInvestigation(id, user.id)

    const report = await prisma.report.findFirst({ where: { id: reportId, investigationId: id } })
    if (!report) throw notFound('Report')

    const document = report.snapshot as unknown as ReportDocument
    const pdf = await renderReportPdf(document)
    const filename = `${id}-${document.title.replace(/\s+/g, '-')}.pdf`

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${asciiFilename(filename)}"`,
        'Content-Length': String(pdf.length),
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  })
}

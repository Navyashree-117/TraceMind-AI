import type { NextRequest } from 'next/server'
import { answer } from '@/lib/assistant'
import { prisma } from '@/lib/server/db'
import { json, noContent, readJson, route } from '@/lib/server/errors'
import { assertSameOrigin, noStore, requireInvestigation } from '@/lib/server/auth'
import { requireUser } from '@/lib/server/session'
import { loadCaseData } from '@/lib/server/case-data'
import { toChatMessage } from '@/lib/server/dto'
import { questionSchema } from '@/lib/server/validation'
import { rateLimit } from '@/lib/server/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Params = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Params) {
  return route(async () => {
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    const conversation = await prisma.conversation.findUnique({
      where: { investigationId: id },
      include: { messages: { orderBy: { at: 'asc' } } },
    })
    return noStore(json(conversation?.messages.map(toChatMessage) ?? []))
  })
}

export async function POST(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    await rateLimit(`assistant:${user.id}`, 120, 3600)

    const body = questionSchema.parse(await readJson(req))
    const data = await loadCaseData(id, user.id)
    const result = answer(body.question, data)

    const assistantMessage = await prisma.$transaction(async (tx) => {
      const conversation = await tx.conversation.upsert({
        where: { investigationId: id },
        create: { investigationId: id },
        update: {},
      })
      await tx.chatMessage.create({
        data: { conversationId: conversation.id, role: 'user', text: body.question },
      })
      return tx.chatMessage.create({
        data: {
          conversationId: conversation.id,
          role: 'assistant',
          text: result.intro,
          answer: result as unknown as object,
        },
      })
    })

    return noStore(json({ message: toChatMessage(assistantMessage), answer: result }))
  })
}

export async function DELETE(req: NextRequest, { params }: Params) {
  return route(async () => {
    assertSameOrigin(req)
    const user = await requireUser(req)
    const { id } = await params
    await requireInvestigation(id, user.id)
    await prisma.conversation.deleteMany({ where: { investigationId: id } })
    return noContent()
  })
}

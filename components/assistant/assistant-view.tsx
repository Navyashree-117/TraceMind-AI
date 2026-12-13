'use client'

import { Info, Send, Sparkles, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CasePicker, NoInvestigations, useSelectedCase } from '@/components/app/case-picker'
import { LoadingBlock, PageContainer, PageHeader, Panel } from '@/components/app/page-primitives'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { answer, SUGGESTED_QUERIES, type AnswerBlock } from '@/lib/assistant'
import { isBackendConfigured } from '@/lib/api/client'
import { assistantApi } from '@/lib/api/services'
import { formatDateTime } from '@/lib/format'
import { useHydrated, useInvestigationData } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import type { ChatMessage } from '@/lib/types'
import { cn } from '@/lib/utils'

const EMPTY: ChatMessage[] = []

const BLOCK_STYLES: Record<AnswerBlock['kind'], { label: string; cls: string }> = {
  confirmed: { label: 'Confirmed evidence', cls: 'border-success/40 bg-success/5 text-success' },
  suspicious: { label: 'Suspicious pattern', cls: 'border-warning/40 bg-warning/5 text-warning' },
  hypothesis: { label: 'Hypothesis', cls: 'border-violet-bright/40 bg-violet/10 text-lavender' },
  info: { label: 'Context', cls: 'border-border bg-muted/30 text-muted-foreground' },
}

const uid = () => Math.random().toString(36).slice(2, 10)

export function AssistantView() {
  const hydrated = useHydrated()
  const { investigations, caseId } = useSelectedCase()
  const data = useInvestigationData(caseId)
  const messages = useStore((s) => (caseId ? s.conversations[caseId] : undefined)) ?? EMPTY
  const appendMessages = useStore((s) => s.appendMessages)
  const clearConversation = useStore((s) => s.clearConversation)
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, thinking])

  if (!hydrated) return <PageContainer><LoadingBlock /></PageContainer>

  async function ask(question: string) {
    const q = question.trim()
    if (!q || !caseId || !data.investigation || thinking) return
    const at = new Date().toISOString()
    appendMessages(caseId, [{ id: uid(), role: 'user', text: q, at }])
    setInput('')
    setThinking(true)
    try {
      if (isBackendConfigured) {
        // The server retrieves from this case's evidence and persists both turns.
        const { message } = await assistantApi.ask(caseId, q)
        appendMessages(caseId, [message])
        return
      }
      await new Promise((resolve) => setTimeout(resolve, 350))
      const result = answer(q, data)
      appendMessages(caseId, [{ id: uid(), role: 'assistant', text: result.intro, at: new Date().toISOString(), answer: result }])
    } catch (error) {
      toast.error('The assistant could not answer that question.', {
        description: error instanceof Error ? error.message : 'The server could not be reached.',
      })
    } finally {
      setThinking(false)
    }
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="AI Assistant"
        title="Ask TraceMind"
        description="Query a case's evidence in plain language. Every answer cites the evidence records it is drawn from."
        actions={investigations.length > 0 && <CasePicker value={caseId} />}
      />
      {investigations.length === 0 ? (
        <NoInvestigations what="the AI Assistant" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <Panel className="min-h-[60vh] gap-0 p-0">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <p className="text-sm text-muted-foreground">
                Context: <span className="font-mono text-lavender">{caseId}</span> · {data.events.length} events · {data.findings.length} findings
              </p>
              <Button variant="ghost" size="sm" disabled={!messages.length} onClick={() => caseId && clearConversation(caseId)}>
                <Trash2 className="size-4" aria-hidden="true" /> Clear
              </Button>
            </div>
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-5" aria-live="polite">
              {messages.length === 0 && (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-center">
                  <Sparkles className="size-8 text-lavender" aria-hidden="true" />
                  <p className="max-w-sm text-sm leading-relaxed text-muted-foreground text-pretty">
                    {data.events.length
                      ? 'Ask about suspicious IPs, accounts, timelines or relationships in this case.'
                      : 'This case has no extracted events yet. Upload evidence so the assistant has something to reason over.'}
                  </p>
                  {!data.events.length && (
                    <Link href={`/evidence?case=${encodeURIComponent(caseId ?? '')}`} className="text-sm text-lavender hover:text-foreground">
                      Upload evidence →
                    </Link>
                  )}
                </div>
              )}
              {messages.map((m) => (
                <Message key={m.id} message={m} />
              ))}
              {thinking && <p className="text-sm text-muted-foreground" role="status">Searching case evidence…</p>}
              <div ref={endRef} />
            </div>
            <form
              className="flex gap-2 border-t border-border p-3"
              onSubmit={(e) => {
                e.preventDefault()
                ask(input)
              }}
            >
              <label htmlFor="assistant-input" className="sr-only">Ask a question</label>
              <Textarea
                id="assistant-input"
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                    e.preventDefault()
                    ask(input)
                  }
                }}
                placeholder="e.g. Which accounts share an IP?"
                className="min-h-10 resize-none"
              />
              <Button type="submit" disabled={!input.trim() || thinking} aria-label="Send">
                <Send className="size-4" aria-hidden="true" />
              </Button>
            </form>
          </Panel>
          <div className="flex flex-col gap-4">
            <Panel title="Suggested questions">
              <ul className="flex flex-col gap-1.5">
                {SUGGESTED_QUERIES.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => ask(q)}
                      disabled={thinking}
                      className="w-full rounded-lg border border-border px-3 py-2 text-left text-sm text-foreground transition-colors hover:border-violet-bright/60 hover:bg-violet/10 disabled:opacity-50"
                    >
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel className="gap-2">
              <p className="flex items-center gap-2 text-sm font-medium"><Info className="size-4 text-lavender" aria-hidden="true" /> How answers are produced</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {isBackendConfigured
                  ? 'Answers are produced by deterministic retrieval over this case’s stored events and findings, executed on the server and saved to the case conversation.'
                  : 'No language model is connected yet. Answers are generated by deterministic retrieval over this case’s extracted events and findings. The interface is ready for a backend LLM/RAG service via assistantApi.ask.'}
              </p>
            </Panel>
          </div>
        </div>
      )}
    </PageContainer>
  )
}

function Message({ message }: { message: ChatMessage }) {
  const tz = useStore((s) => s.settings.timezoneDisplay)
  if (message.role === 'user') {
    return (
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-violet px-4 py-2.5 text-sm text-primary-foreground">
        {message.text}
      </div>
    )
  }
  return (
    <div className="flex max-w-[95%] flex-col gap-3 rounded-2xl rounded-bl-sm border border-border bg-panel-strong/60 px-4 py-3">
      <p className="text-sm leading-relaxed text-foreground">{message.text}</p>
      {message.answer?.blocks.map((b, i) => (
        <div key={i} className={cn('flex flex-col gap-2 rounded-xl border p-3', BLOCK_STYLES[b.kind].cls)}>
          <p className="text-xs font-semibold tracking-wide uppercase">{BLOCK_STYLES[b.kind].label} · {b.title}</p>
          <ul className="flex flex-col gap-2">
            {b.items.map((it, j) => (
              <li key={j} className="flex flex-col gap-1">
                <span className="text-sm leading-relaxed text-foreground">{it.text}</span>
                {it.citations.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {it.citations.map((c, k) => (
                      <span key={k} className="rounded border border-border bg-background/60 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                        {c.evidence ?? 'evidence'}
                        {c.timestamp ? ` · ${formatDateTime(c.timestamp, tz)}` : ''}
                      </span>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

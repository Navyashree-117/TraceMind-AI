'use client'

import { Sparkles } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from './app-providers'

export function FloatingAssistant() {
  const pathname = usePathname()
  const { user } = useAuth()
  if (!user || pathname.startsWith('/assistant')) return null
  const caseId = pathname.match(/^\/investigations\/([^/]+)/)?.[1]
  const href = caseId ? `/assistant?case=${encodeURIComponent(caseId)}` : '/assistant'

  return (
    <Link
      href={href}
      aria-label={caseId ? `Ask the AI Assistant about ${decodeURIComponent(caseId)}` : 'Open the AI Assistant'}
      className="group fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-full border border-violet/50 bg-panel-strong py-2.5 pr-4 pl-3 text-sm font-medium text-foreground shadow-[0_8px_32px_rgb(118_43_255/0.35)] backdrop-blur-xl transition-all hover:border-violet-bright hover:shadow-[0_8px_40px_rgb(139_69_255/0.55)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-bright"
    >
      <span className="flex size-7 items-center justify-center rounded-full bg-violet">
        <Sparkles className="size-3.5" aria-hidden="true" />
      </span>
      <span className="hidden sm:inline">Ask TraceMind</span>
    </Link>
  )
}

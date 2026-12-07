import { Fingerprint, ShieldAlert } from 'lucide-react'
import { authMode } from '@/lib/api/auth'

export function AuthShell({ title, description, children, footer }: { title: string; description: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 px-4 py-12 md:py-20">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl border border-violet/40 bg-violet/15">
          <Fingerprint className="size-6 text-lavender" aria-hidden="true" />
        </span>
        <h1 className="font-serif text-4xl font-semibold text-balance text-foreground">{title}</h1>
        <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{description}</p>
      </div>
      <div className="glass flex flex-col gap-5 rounded-2xl p-6">{children}</div>
      {authMode === 'local-preview' && (
        <p className="flex gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs leading-relaxed text-warning">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Local preview mode: no backend is connected, so accounts are stored only in this browser and are not secure.
            Set <code className="font-mono">NEXT_PUBLIC_API_BASE_URL</code> to use real server-side authentication.
          </span>
        </p>
      )}
      {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
    </div>
  )
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg border border-alert/40 bg-alert/10 px-3 py-2 text-sm text-alert">
      {message}
    </p>
  )
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

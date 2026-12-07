import { cn } from '@/lib/utils'

export function PageContainer({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-auto flex w-full max-w-[1600px] flex-col gap-6 px-4 py-8 pb-24 md:px-8', className)}>{children}</div>
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex flex-col gap-1.5">
        {eyebrow && <p className="text-xs font-medium tracking-[0.2em] text-lavender uppercase">{eyebrow}</p>}
        <h1 className="font-serif text-4xl font-semibold text-balance text-foreground md:text-5xl">{title}</h1>
        {description && <div className="max-w-2xl text-sm leading-relaxed text-pretty text-muted-foreground">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({
  children,
  className,
  title,
  description,
  actions,
  as: Tag = 'section',
}: {
  children: React.ReactNode
  className?: string
  title?: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  as?: 'section' | 'div' | 'article'
}) {
  return (
    <Tag className={cn('glass flex min-w-0 flex-col gap-4 rounded-2xl p-5', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            {title && <h2 className="text-base font-semibold text-foreground">{title}</h2>}
            {description && <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </Tag>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl border border-violet/40 bg-violet/10 text-lavender">{icon}</span>
      <div className="flex flex-col gap-1">
        <p className="font-medium text-foreground">{title}</p>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground text-pretty">{description}</p>
      </div>
      {action}
    </div>
  )
}

export function LoadingBlock({ label = 'Loading workspace…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex flex-col gap-3', className)}>
      <span className="sr-only">{label}</span>
      <div className="h-8 w-64 animate-pulse rounded-lg bg-muted/60" />
      <div className="h-40 animate-pulse rounded-2xl bg-muted/40" />
      <div className="h-64 animate-pulse rounded-2xl bg-muted/30" />
    </div>
  )
}

export const selectClass =
  'h-9 rounded-lg border border-border bg-secondary/80 px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40'

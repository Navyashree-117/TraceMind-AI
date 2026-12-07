'use client'

import { Bell, ChevronDown, Fingerprint, LogOut, Menu, Settings, User, X } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { useAuth } from './app-providers'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { relativeTime } from '@/lib/format'
import { useAllFindings, useHydrated } from '@/lib/hooks'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/investigations', label: 'Investigations' },
  { href: '/evidence', label: 'Evidence' },
  { href: '/analysis', label: 'Analysis' },
  { href: '/assistant', label: 'AI Assistant' },
  { href: '/reports', label: 'Reports' },
]

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

export function TopNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const { user, ready } = useAuth()
  const nav = user ? NAV : NAV.slice(0, 1)

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-background/60 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-6 px-4 md:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-md focus-visible:outline-2" aria-label="TraceMind AI home">
          <span className="flex size-8 items-center justify-center rounded-lg border border-violet/40 bg-violet/15">
            <Fingerprint className="size-4.5 text-lavender" aria-hidden="true" />
          </span>
          <span className="font-serif text-xl font-semibold tracking-wide text-foreground">TraceMind AI</span>
        </Link>

        <nav aria-label="Primary" className="hidden flex-1 items-center gap-1 lg:flex">
          {nav.map((item) => {
            const active = isActive(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative rounded-md px-3 py-2 text-sm transition-colors',
                  active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-violet-bright shadow-[0_0_12px_rgb(139_69_255/0.8)]" />
                )}
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <Notifications />
              <ProfileMenu />
            </>
          ) : ready ? (
            <>
              <Link href="/login" className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground">
                Sign in
              </Link>
              <Link href="/signup" className={cn(buttonVariants(), 'h-9 px-4')}>
                Create account
              </Link>
            </>
          ) : null}
          {user && <button
            type="button"
            className="flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground hover:text-foreground lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? 'Close navigation' : 'Open navigation'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>}
        </div>
      </div>

      {open && user && (
        <nav id="mobile-nav" aria-label="Primary mobile" className="border-t border-hairline px-4 py-3 lg:hidden">
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {[...NAV, { href: '/settings', label: 'Settings' }].map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'block rounded-md px-3 py-2 text-sm',
                    isActive(pathname, item.href) ? 'bg-violet/15 text-foreground' : 'text-muted-foreground hover:bg-accent',
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  )
}

function Notifications() {
  const router = useRouter()
  const hydrated = useHydrated()
  const activity = useStore((s) => s.activity)
  const readAt = useStore((s) => s.notificationsReadAt)
  const settings = useStore((s) => s.settings)
  const markRead = useStore((s) => s.markNotificationsRead)
  const findings = useAllFindings()
  const reviews = useStore((s) => s.reviews)

  const items = useMemo(() => {
    const list: { id: string; text: string; at: string; href: string; tone: 'alert' | 'info' }[] = []
    activity.forEach((a) => {
      if (a.kind === 'evidence' && !settings.notifyEvidenceProcessed) return
      if (a.kind === 'report' && !settings.notifyReportReady) return
      if (!['evidence', 'report', 'created', 'analysis'].includes(a.kind)) return
      list.push({ id: a.id, text: `${a.investigationId}: ${a.message}`, at: a.at, href: `/investigations/${a.investigationId}`, tone: 'info' })
    })
    if (settings.notifyHighSeverity) {
      findings
        .filter((f) => (f.severity === 'High' || f.severity === 'Critical') && (reviews[f.id] ?? 'unreviewed') === 'unreviewed')
        .forEach((f) =>
          list.push({
            id: f.id,
            text: `${f.severity}: ${f.title}`,
            at: f.timestamp,
            href: `/investigations/${f.investigationId}?tab=analysis`,
            tone: 'alert',
          }),
        )
    }
    return list.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8)
  }, [activity, findings, reviews, settings])

  const unread = hydrated ? items.filter((i) => i.at > readAt || i.tone === 'alert').length : 0

  return (
    <DropdownMenu onOpenChange={(o) => !o && markRead()}>
      <DropdownMenuTrigger
        className="relative flex size-9 items-center justify-center rounded-lg border border-border text-muted-foreground transition-colors hover:text-foreground"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
      >
        <Bell className="size-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full bg-alert px-1 text-[10px] font-semibold leading-4 text-foreground">
            {unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 border border-border bg-popover">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-xs text-muted-foreground">Notifications</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {items.length === 0 && <p className="px-2 py-4 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>}
        {items.map((n) => (
          <DropdownMenuItem key={n.id} onClick={() => router.push(n.href)} className="flex items-start gap-2 py-2">
            <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', n.tone === 'alert' ? 'bg-alert' : 'bg-lavender')} />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm leading-snug text-pretty">{n.text}</span>
              <span className="text-xs text-muted-foreground">{relativeTime(n.at)}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function ProfileMenu() {
  const router = useRouter()
  const settings = useStore((s) => s.settings)
  const hydrated = useHydrated()
  const { user, signOut } = useAuth()
  const displayName = settings.name || user?.name || user?.email || ''
  const initials = displayName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center gap-2 rounded-lg border border-border py-1 pr-2 pl-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Open profile menu"
      >
        <span className="flex size-7 items-center justify-center rounded-md bg-violet/25 text-xs font-semibold text-lavender">
          {hydrated ? initials : ''}
        </span>
        <span className="hidden max-w-32 truncate md:inline">{hydrated ? displayName : ''}</span>
        <ChevronDown className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 border border-border bg-popover">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="text-sm text-foreground">{displayName}</span>
            <span className="truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
            {user?.isDemo && <span className="text-xs font-normal text-warning">Synthetic demo workspace</span>}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push('/settings#profile')}>
          <User className="size-4" /> Profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push('/settings')}>
          <Settings className="size-4" /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => router.push('/settings#notifications')}>
          <Bell className="size-4" /> Notification preferences
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => signOut()}>
          <LogOut className="size-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

'use client'

import { usePathname, useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { toast } from 'sonner'
import * as authApi from '@/lib/api/auth'
import { isBackendConfigured } from '@/lib/api/client'
import { workspaceApi } from '@/lib/api/workspace'
import { seedDemo } from '@/lib/evidence'
import { HydrationContext } from '@/lib/hooks'
import { switchWorkspace, useStore } from '@/lib/store'
import type { AuthUser } from '@/lib/types'
import { LoadingBlock, PageContainer } from './page-primitives'

interface AuthContextValue {
  user: AuthUser | null
  ready: boolean
  setSession: (user: AuthUser | null) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AppProviders')
  return ctx
}

export const PUBLIC_ROUTES = ['/', '/login', '/signup', '/forgot-password', '/reset-password']
const AUTH_ROUTES = ['/login', '/signup', '/forgot-password']

async function loadWorkspace(user: AuthUser | null) {
  await switchWorkspace(user)
  if (!user) return

  if (isBackendConfigured) {
    // The server is the source of truth: one snapshot replaces the local cache.
    try {
      const snapshot = await workspaceApi.get()
      useStore.getState().replaceAll(snapshot)
    } catch (error) {
      toast.error('Could not load your workspace from the server.', {
        description: error instanceof Error ? error.message : undefined,
      })
    }
    return
  }

  const state = useStore.getState()
  if (user.isDemo && !state.seeded) await seedDemo(true)
  useStore
    .getState()
    .evidence.filter((e) => e.status === 'processing')
    .forEach((e) =>
      useStore.getState().updateEvidence(e.id, {
        status: 'failed',
        statusMessage: 'Processing was interrupted. Original file preserved; remove and re-upload to retry.',
      }),
    )
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [ready, setReady] = useState(false)
  const reduceMotion = useStore((s) => s.settings.reduceMotion)
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let session: AuthUser | null = null
      try {
        session = await authApi.getSession()
      } catch {
        toast.error('Could not reach the authentication service.')
      }
      await loadWorkspace(session)
      if (cancelled) return
      setUser(session)
      setReady(true)
    })()
    const onFull = () => toast.error('Local storage is full. Remove evidence files to free space.')
    window.addEventListener('tracemind:storage-full', onFull)
    return () => {
      cancelled = true
      window.removeEventListener('tracemind:storage-full', onFull)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion)
  }, [reduceMotion])

  const isPublic = PUBLIC_ROUTES.includes(pathname)
  const isAuthRoute = AUTH_ROUTES.includes(pathname)

  useEffect(() => {
    if (!ready) return
    if (!user && !isPublic) router.replace(`/login?next=${encodeURIComponent(pathname)}`)
    if (user && isAuthRoute) router.replace('/dashboard')
  }, [ready, user, isPublic, isAuthRoute, pathname, router])

  const setSession = useCallback(async (next: AuthUser | null) => {
    setReady(false)
    await loadWorkspace(next)
    setUser(next)
    setReady(true)
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authApi.signOut()
    } finally {
      await setSession(null)
      router.replace('/login')
    }
  }, [router, setSession])

  const blocked = !ready || (!user && !isPublic)

  return (
    <AuthContext.Provider value={{ user, ready, setSession, signOut }}>
      <HydrationContext.Provider value={ready && !!user}>
        {blocked && !isPublic ? (
          <PageContainer>
            <LoadingBlock label={ready ? 'Redirecting to sign in…' : 'Loading your workspace…'} />
          </PageContainer>
        ) : (
          children
        )}
      </HydrationContext.Provider>
    </AuthContext.Provider>
  )
}

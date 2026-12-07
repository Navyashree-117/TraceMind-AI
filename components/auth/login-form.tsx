'use client'

import { FlaskConical, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { useAuth } from '@/components/app/app-providers'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { signIn, startDemoSession } from '@/lib/api/auth'
import { AuthShell, EMAIL_RE, FormError } from './auth-shell'

function safeNext(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/dashboard'
}

export function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const { setSession } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<'form' | 'demo' | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email')).trim()
    const password = String(form.get('password'))
    if (!EMAIL_RE.test(email)) return setError('Enter a valid email address.')
    if (!password) return setError('Enter your password.')
    setError(null)
    setPending('form')
    try {
      const user = await signIn(email, password)
      await setSession(user)
      router.replace(safeNext(params.get('next')))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.')
      setPending(null)
    }
  }

  async function openDemo() {
    setPending('demo')
    const user = await startDemoSession()
    await setSession(user)
    router.replace('/dashboard')
  }

  return (
    <AuthShell
      title="Sign in"
      description="Access your private investigation workspace."
      footer={
        <>
          New to TraceMind?{' '}
          <Link href="/signup" className="text-lavender hover:text-foreground">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={error} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="text-xs text-lavender hover:text-foreground">
              Forgot password?
            </Link>
          </div>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <Button type="submit" disabled={pending !== null} className="h-10">
          {pending === 'form' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          Sign in
        </Button>
      </form>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <div className="flex flex-col gap-2">
        <Button type="button" variant="outline" onClick={openDemo} disabled={pending !== null} className="h-10">
          {pending === 'demo' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <FlaskConical className="size-4" aria-hidden="true" />}
          Explore the synthetic demo workspace
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          A separate sandbox with clearly labelled synthetic evidence. It never mixes with real accounts.
        </p>
      </div>
    </AuthShell>
  )
}

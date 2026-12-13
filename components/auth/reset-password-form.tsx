'use client'

import { CheckCircle2, Loader2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { confirmPasswordReset } from '@/lib/api/auth'
import { AuthShell, FormError } from './auth-shell'

export function ResetPasswordForm() {
  const [token, setToken] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)

  // Read the token from the URL in an effect so the page can stay statically rendered.
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get('token') ?? '')
  }, [])

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const password = String(form.get('password') ?? '')
    const confirm = String(form.get('confirm') ?? '')
    if (password.length < 8) return setError('Use at least 8 characters.')
    if (password !== confirm) return setError('The passwords do not match.')
    if (!token) return setError('This reset link is missing its token. Request a new one.')
    setError(null)
    setPending(true)
    try {
      await confirmPasswordReset(token, password)
      setDone(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The password could not be reset.')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      description="Reset links are single-use and expire after 30 minutes."
      footer={
        <Link href="/login" className="text-lavender hover:text-foreground">
          Back to sign in
        </Link>
      }
    >
      {done ? (
        <div role="status" className="flex flex-col items-center gap-3 text-center">
          <CheckCircle2 className="size-8 text-success" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-pretty">
            Your password has been updated and all other sessions were signed out.
          </p>
          <Link href="/login" className="text-sm text-lavender hover:text-foreground">
            Sign in with the new password →
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormError message={error} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">New password</Label>
            <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm">Confirm password</Label>
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
          </div>
          <Button type="submit" disabled={pending || !token} className="h-10">
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Update password
          </Button>
          {!token && (
            <p className="text-xs text-muted-foreground">
              Open this page from the link in your reset email, or{' '}
              <Link href="/forgot-password" className="text-lavender hover:text-foreground">
                request a new link
              </Link>
              .
            </p>
          )}
        </form>
      )}
    </AuthShell>
  )
}

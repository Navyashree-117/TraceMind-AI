'use client'

import { Loader2, MailCheck } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { requestPasswordReset } from '@/lib/api/auth'
import { AuthShell, EMAIL_RE, FormError } from './auth-shell'

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<{ email: string; delivered: boolean } | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email')).trim()
    if (!EMAIL_RE.test(email)) return setError('Enter a valid email address.')
    setError(null)
    setPending(true)
    try {
      const { delivered } = await requestPasswordReset(email)
      setResult({ email, delivered })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthShell
      title="Reset password"
      description="Enter your account email and we'll send reset instructions."
      footer={
        <Link href="/login" className="text-lavender hover:text-foreground">
          Back to sign in
        </Link>
      }
    >
      {result ? (
        <div role="status" className="flex flex-col items-center gap-3 text-center">
          <MailCheck className="size-8 text-success" aria-hidden="true" />
          {result.delivered ? (
            <p className="text-sm leading-relaxed text-pretty">
              If an account exists for <strong>{result.email}</strong>, a reset link is on its way.
            </p>
          ) : (
            <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
              Password reset emails are sent by the backend, which isn&apos;t connected yet. Once it is, this form will send a
              reset link to <strong className="text-foreground">{result.email}</strong>.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormError message={error} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <Button type="submit" disabled={pending} className="h-10">
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

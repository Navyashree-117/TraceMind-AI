import { DEMO_USER_ID } from '../sample-data'
import type { AuthUser } from '../types'
import { ApiError, apiFetch, isBackendConfigured } from './client'

/**
 * Authentication service.
 *
 * With a backend configured, every call goes to the server, which owns password hashing,
 * sessions (HttpOnly cookies) and reset emails.
 *
 * Without one, a LOCAL PREVIEW adapter keeps accounts in this browser so the multi-user
 * workflow can be exercised. It is NOT secure: anyone with access to the browser can read
 * or modify it. It exists only for frontend development and must not be shipped as auth.
 */

export const authMode: 'backend' | 'local-preview' = isBackendConfigured ? 'backend' : 'local-preview'

export interface SignUpInput {
  name: string
  email: string
  password: string
}

const ACCOUNTS_KEY = 'tracemind:local-preview:accounts'
const SESSION_KEY = 'tracemind:local-preview:session'

interface LocalAccount extends AuthUser {
  passwordDigest: string
}

const readAccounts = (): LocalAccount[] => {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNTS_KEY) ?? '[]')
  } catch {
    return []
  }
}

async function digest(email: string, password: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${email.toLowerCase()}:${password}`))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

const toUser = ({ id, name, email, isDemo }: AuthUser): AuthUser => ({ id, name, email, isDemo })

export const DEMO_USER: AuthUser = { id: DEMO_USER_ID, name: 'Demo Analyst', email: 'demo@synthetic.local', isDemo: true }

export async function getSession(): Promise<AuthUser | null> {
  if (isBackendConfigured) {
    try {
      return await apiFetch<AuthUser>('/api/auth/session')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null
      throw e
    }
  }
  const id = localStorage.getItem(SESSION_KEY)
  if (!id) return null
  if (id === DEMO_USER_ID) return DEMO_USER
  const account = readAccounts().find((a) => a.id === id)
  return account ? toUser(account) : null
}

export async function signIn(email: string, password: string): Promise<AuthUser> {
  if (isBackendConfigured) return apiFetch<AuthUser>('/api/auth/sign-in', { method: 'POST', json: { email, password } })
  const account = readAccounts().find((a) => a.email.toLowerCase() === email.toLowerCase())
  if (!account || account.passwordDigest !== (await digest(email, password))) {
    throw new ApiError('Incorrect email or password.', 401, 'invalid_credentials')
  }
  localStorage.setItem(SESSION_KEY, account.id)
  return toUser(account)
}

export async function signUp(input: SignUpInput): Promise<AuthUser> {
  if (isBackendConfigured) return apiFetch<AuthUser>('/api/auth/sign-up', { method: 'POST', json: input })
  const accounts = readAccounts()
  if (accounts.some((a) => a.email.toLowerCase() === input.email.toLowerCase())) {
    throw new ApiError('An account with this email already exists.', 409, 'email_taken')
  }
  const account: LocalAccount = {
    id: `usr_${crypto.randomUUID()}`,
    name: input.name,
    email: input.email,
    passwordDigest: await digest(input.email, input.password),
  }
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify([...accounts, account]))
  localStorage.setItem(SESSION_KEY, account.id)
  return toUser(account)
}

export async function startDemoSession(): Promise<AuthUser> {
  if (isBackendConfigured) return apiFetch<AuthUser>('/api/auth/demo', { method: 'POST' })
  localStorage.setItem(SESSION_KEY, DEMO_USER_ID)
  return DEMO_USER
}

export async function signOut() {
  if (isBackendConfigured) return apiFetch<void>('/api/auth/sign-out', { method: 'POST' })
  localStorage.removeItem(SESSION_KEY)
}

/** Always resolves without revealing whether the address has an account. */
export async function requestPasswordReset(email: string): Promise<{ delivered: boolean }> {
  if (isBackendConfigured) {
    await apiFetch<void>('/api/auth/password-reset', { method: 'POST', json: { email } })
    return { delivered: true }
  }
  return { delivered: false }
}

/** Completes the flow started by `requestPasswordReset`; the token comes from the email. */
export async function confirmPasswordReset(token: string, password: string): Promise<void> {
  if (!isBackendConfigured) {
    throw new ApiError('Password reset requires a connected backend.', 0, 'backend_unconfigured')
  }
  await apiFetch<void>('/api/auth/password-reset/confirm', { method: 'POST', json: { token, password } })
}

export async function updateProfileName(userId: string, name: string) {
  if (isBackendConfigured) return apiFetch<AuthUser>('/api/auth/profile', { method: 'PATCH', json: { name } })
  const accounts = readAccounts().map((a) => (a.id === userId ? { ...a, name } : a))
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

export async function changePassword(userId: string, current: string, next: string) {
  if (isBackendConfigured) {
    return apiFetch<void>('/api/auth/password', { method: 'POST', json: { current, next } })
  }
  const accounts = readAccounts()
  const account = accounts.find((a) => a.id === userId)
  if (!account || account.passwordDigest !== (await digest(account.email, current))) {
    throw new ApiError('Current password is incorrect.', 401, 'invalid_credentials')
  }
  account.passwordDigest = await digest(account.email, next)
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

export async function deleteAccount(userId: string) {
  if (isBackendConfigured) return apiFetch<void>('/api/auth/account', { method: 'DELETE' })
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(readAccounts().filter((a) => a.id !== userId)))
  localStorage.removeItem(SESSION_KEY)
}

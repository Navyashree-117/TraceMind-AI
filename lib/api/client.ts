/**
 * Thin HTTP client for the TraceMind backend.
 *
 * Set NEXT_PUBLIC_API_BASE_URL to the backend origin to enable it. Authentication is
 * expected to use an HttpOnly session cookie issued by the backend, so no token is ever
 * read or stored by this frontend. Never place API keys in NEXT_PUBLIC_* variables.
 */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, '') ?? ''
export const isBackendConfigured = API_BASE_URL.length > 0

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiFetch<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  if (!isBackendConfigured) throw new ApiError('Backend is not configured', 0, 'backend_unconfigured')
  const { json, headers, ...rest } = init
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  })
  if (!res.ok) {
    let message = `Request failed (${res.status})`
    let code: string | undefined
    try {
      const body = await res.json()
      message = body.message ?? message
      code = body.code
    } catch {}
    throw new ApiError(message, res.status, code)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

export class AppError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly code = 'bad_request',
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export const unauthorized = () => new AppError('Authentication required.', 401, 'unauthorized')
export const forbidden = () => new AppError('Request rejected.', 403, 'forbidden')
export const notFound = (what = 'Resource') => new AppError(`${what} not found.`, 404, 'not_found')

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init)
}

export function noContent() {
  return new NextResponse(null, { status: 204 })
}

/** Parses a JSON body, converting malformed input into a 400 instead of a 500. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    throw new AppError('Request body must be valid JSON.', 400, 'invalid_json')
  }
}

/** Wraps a route handler with uniform error responses and no leaked internals. */
export async function route(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json({ message: error.message, code: error.code }, { status: error.status })
    }
    if (error instanceof ZodError) {
      const first = error.issues[0]
      return NextResponse.json(
        { message: first?.message ?? 'Invalid request.', code: 'validation_error', issues: error.issues },
        { status: 422 },
      )
    }
    console.error('[api] unhandled error', error)
    return NextResponse.json({ message: 'Something went wrong.', code: 'internal_error' }, { status: 500 })
  }
}

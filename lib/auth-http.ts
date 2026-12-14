import { NextResponse, type NextRequest } from 'next/server'
import { AuthError } from './jwt-auth'
import { auditUserAgent, runAsAuditActor } from './audit-context'
import { clientAddress } from './trusted-proxies'
import { checkRateLimit } from './rate-limit'
import { logger } from './logger'

/** Shared plumbing for the /api/auth routes. */

export const noStore = {
  'Cache-Control': 'private, no-cache, no-store, max-age=0, must-revalidate',
}

export function authError(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json(
      { message: err.message, code: err.code },
      { status: err.status, headers: noStore }
    )
  }
  logger.error({ err }, '[auth] unexpected error')
  return NextResponse.json(
    { message: 'Something went wrong', code: 'SERVER_ERROR' },
    { status: 500, headers: noStore }
  )
}

export async function readJson(request: NextRequest): Promise<Record<string, unknown>> {
  try {
    const body = await request.json()
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export const ipOf = (request: NextRequest) => clientAddress(request.headers) ?? undefined
export const userAgentOf = (request: NextRequest) =>
  auditUserAgent(request.headers.get('user-agent'))

/** Changes made inside are logged as made from the web, from this address. */
export function audited<T>(request: NextRequest, fn: () => Promise<T>): Promise<T> {
  return runAsAuditActor(
    { source: 'web', ipAddress: ipOf(request), userAgent: userAgentOf(request) },
    fn
  )
}

/** Throws 429 once `limit` requests per minute from this address have been made to `name`. */
export async function limit(request: NextRequest, name: string, perMinute: number): Promise<void> {
  const result = await checkRateLimit(
    `auth:${name}:${ipOf(request) ?? 'unknown'}`,
    perMinute,
    60_000
  )
  if (!result.allowed) {
    throw new AuthError(429, 'Too many requests. Try again shortly.', 'RATE_LIMITED')
  }
}

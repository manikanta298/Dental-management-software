import { NextResponse, type NextRequest } from 'next/server'
import {
  AuthError,
  appBaseUrl,
  applyCookies,
  authCookies,
  createSession,
  readCookie,
  safeRedirectPath,
} from '@/lib/jwt-auth'
import { OIDC_COOKIE, completeOidc, oidcConfigured } from '@/lib/oidc'
import { audited, ipOf, limit, userAgentOf } from '@/lib/auth-http'

// The identity provider sends the browser back here with ?code&state.
export async function GET(request: NextRequest) {
  const fail = (code: string) =>
    NextResponse.redirect(`${appBaseUrl()}/login?error=${encodeURIComponent(code)}`, 302)
  try {
    if (!oidcConfigured()) return fail('OIDC_DISABLED')
    await limit(request, 'oidc', 10)

    const code = request.nextUrl.searchParams.get('code')
    const state = request.nextUrl.searchParams.get('state')
    const cookie = readCookie(request.headers.get('cookie'), OIDC_COOKIE)
    if (!code || !state || !cookie) return fail('OIDC_STATE')

    const { userId, callbackPath } = await completeOidc({ code, state, cookie })
    const tokens = await audited(request, () =>
      createSession({ userId, ipAddress: ipOf(request), userAgent: userAgentOf(request) })
    )
    const response = NextResponse.redirect(`${appBaseUrl()}${safeRedirectPath(callbackPath)}`, 302)
    response.cookies.set(OIDC_COOKIE, '', { path: '/api/auth/oidc', maxAge: 0 })
    return applyCookies(response, authCookies(tokens))
  } catch (err) {
    return fail(err instanceof AuthError ? (err.code ?? 'OIDC_FAILED') : 'OIDC_FAILED')
  }
}

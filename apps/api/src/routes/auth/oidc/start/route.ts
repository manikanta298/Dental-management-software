import { NextResponse, type NextRequest } from 'next/server'
import { AuthError, appBaseUrl, assertSameOrigin, safeRedirectPath } from '@/lib/jwt-auth'
import { OIDC_COOKIE, beginOidc, oidcConfigured } from '@/lib/oidc'
import { authError, limit, noStore, readJson } from '@/lib/auth-http'

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request)
    if (!oidcConfigured()) throw new AuthError(404, 'SSO is not configured', 'OIDC_DISABLED')
    await limit(request, 'oidc', 10)

    const body = await readJson(request)
    const { url, cookie, maxAge } = await beginOidc(safeRedirectPath(body.callbackURL))
    const response = NextResponse.json({ url, redirect: true }, { headers: noStore })
    response.cookies.set(OIDC_COOKIE, cookie, {
      httpOnly: true,
      secure: appBaseUrl().startsWith('https://'),
      sameSite: 'lax',
      path: '/api/auth/oidc',
      maxAge,
    })
    return response
  } catch (err) {
    return authError(err)
  }
}

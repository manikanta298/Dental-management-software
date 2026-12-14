import { NextResponse, type NextRequest } from 'next/server'
import {
  REFRESH_COOKIE,
  applyCookies,
  assertSameOrigin,
  authCookies,
  clearedAuthCookies,
  readCookie,
  refreshSession,
} from '@/lib/jwt-auth'
import { authError, noStore } from '@/lib/auth-http'

// Explicit refresh, for clients that want to renew before the access token
// expires. Normal browser use never needs it: any request renews on its own.
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request)
    const token = readCookie(request.headers.get('cookie'), REFRESH_COOKIE)
    const tokens = token ? await refreshSession(token) : null
    if (!tokens) {
      return applyCookies(
        NextResponse.json(
          { message: 'Session expired', code: 'SESSION_EXPIRED' },
          { status: 401, headers: noStore }
        ),
        clearedAuthCookies()
      )
    }
    return applyCookies(
      NextResponse.json(tokens.session, { headers: noStore }),
      authCookies(tokens)
    )
  } catch (err) {
    return authError(err)
  }
}

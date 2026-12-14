import { NextResponse, type NextRequest } from 'next/server'
import {
  applyCookies,
  assertSameOrigin,
  clearedAuthCookies,
  revokeSession,
  sessionIdFromHeaders,
} from '@/lib/jwt-auth'
import { authError, noStore } from '@/lib/auth-http'

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request)
    // End the session on the server too, so its refresh token stops working.
    const sid = await sessionIdFromHeaders(request.headers)
    if (sid) await revokeSession(sid)
    return applyCookies(
      NextResponse.json({ success: true }, { headers: noStore }),
      clearedAuthCookies()
    )
  } catch (err) {
    return authError(err)
  }
}

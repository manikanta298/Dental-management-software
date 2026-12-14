import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { getSessionFromHeaders } from '@/lib/jwt-auth'
import { noStore } from '@/lib/auth-http'

// The current session, or null. Renews the cookies when the access token has
// expired but the refresh token is still good (see getSessionFromHeaders).
export async function GET() {
  const session = await getSessionFromHeaders(await headers())
  return NextResponse.json(session, { headers: noStore })
}

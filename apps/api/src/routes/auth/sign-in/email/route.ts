import { NextResponse, type NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import {
  AuthError,
  applyCookies,
  assertSameOrigin,
  authCookies,
  createSession,
  purgeExpiredSessions,
} from '@/lib/jwt-auth'
import { audited, authError, ipOf, limit, noStore, readJson, userAgentOf } from '@/lib/auth-http'

// A hash to compare against when the email is unknown, so a miss takes as long
// as a wrong password and does not reveal which emails have accounts.
const DUMMY_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8ZtG1P0a3m1uq6C8m3jXxJ0vYzE2Gy'

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request)
    await limit(request, 'sign-in', 5)

    const body = await readJson(request)
    const email = typeof body.email === 'string' ? body.email.trim() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!email || !password)
      throw new AuthError(400, 'Email and password are required', 'INVALID_BODY')

    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, password: true },
    })
    const ok = await bcrypt.compare(password, user?.password || DUMMY_HASH)
    if (!user || !user.password || !ok) {
      throw new AuthError(401, 'Invalid email or password', 'INVALID_EMAIL_OR_PASSWORD')
    }

    const tokens = await audited(request, () =>
      createSession({ userId: user.id, ipAddress: ipOf(request), userAgent: userAgentOf(request) })
    )
    void purgeExpiredSessions().catch(() => {})

    const response = NextResponse.json(
      { redirect: false, user: tokens.session.user },
      { headers: noStore }
    )
    return applyCookies(response, authCookies(tokens))
  } catch (err) {
    return authError(err)
  }
}

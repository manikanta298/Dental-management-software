import { NextResponse, type NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import {
  AuthError,
  assertSameOrigin,
  authCookies,
  createSession,
  getSessionFromHeaders,
} from '@/lib/jwt-auth'
import { applyCookies } from '@/lib/jwt-auth'
import { checkNewPassword } from '@/lib/auth-passwords'
import { audited, authError, ipOf, limit, noStore, readJson, userAgentOf } from '@/lib/auth-http'
import { currentAuditActor } from '@/lib/audit-context'
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/lib/password-policy'

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request)
    await limit(request, 'change-password', 5)

    const session = await getSessionFromHeaders(request.headers)
    if (!session) throw new AuthError(401, 'Unauthorized', 'UNAUTHORIZED')

    const body = await readJson(request)
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      throw new AuthError(400, 'Password length is not allowed', 'PASSWORD_LENGTH')
    }

    const account = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { password: true },
    })
    if (!account?.password || !(await bcrypt.compare(currentPassword, account.password))) {
      throw new AuthError(400, 'Current password is incorrect', 'INVALID_PASSWORD')
    }

    const tokens = await audited(request, async () => {
      const actor = currentAuditActor()
      if (actor) actor.userId = session.user.id
      await checkNewPassword({
        kind: 'change',
        userId: session.user.id,
        newPassword,
        currentPassword,
      })

      const hash = await bcrypt.hash(newPassword, 10)
      // Changing the password ends every session (including this one) and starts
      // a fresh one, so any other device is signed out.
      await prisma.$transaction([
        prisma.authSession.deleteMany({ where: { userId: session.user.id } }),
        prisma.user.update({
          where: { id: session.user.id },
          data: { password: hash, mustChangePassword: false },
        }),
      ])
      return createSession({
        userId: session.user.id,
        ipAddress: ipOf(request),
        userAgent: userAgentOf(request),
      })
    })

    return applyCookies(
      NextResponse.json({ status: true }, { headers: noStore }),
      authCookies(tokens)
    )
  } catch (err) {
    return authError(err)
  }
}

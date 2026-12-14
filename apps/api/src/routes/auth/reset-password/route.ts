import { NextResponse, type NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'
import { AuthError, assertSameOrigin, hashToken } from '@/lib/jwt-auth'
import { checkNewPassword, userIdForResetToken } from '@/lib/auth-passwords'
import { audited, authError, limit, noStore, readJson } from '@/lib/auth-http'
import { currentAuditActor } from '@/lib/audit-context'
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@/lib/password-policy'

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request)
    await limit(request, 'reset-password', 10)

    const body = await readJson(request)
    const token = typeof body.token === 'string' ? body.token : ''
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      throw new AuthError(400, 'Password length is not allowed', 'PASSWORD_LENGTH')
    }

    const userId = token ? await userIdForResetToken(token) : null
    if (!userId)
      throw new AuthError(400, 'This reset link is invalid or has expired', 'INVALID_TOKEN')

    await audited(request, async () => {
      // The audit log shows the new password as set by the user themselves.
      const actor = currentAuditActor()
      if (actor) actor.userId = userId
      await checkNewPassword({ kind: 'reset', userId, newPassword })

      const hash = await bcrypt.hash(newPassword, 10)
      await prisma.$transaction([
        // A reset ends every session, so whoever had the old password is out.
        prisma.authSession.deleteMany({ where: { userId } }),
        // The person chose this password, so it no longer needs changing.
        prisma.user.update({
          where: { id: userId },
          data: { password: hash, mustChangePassword: false },
        }),
        prisma.passwordResetToken.update({
          where: { tokenHash: hashToken(token) },
          data: { usedAt: new Date() },
        }),
      ])
    })

    return NextResponse.json({ status: true }, { headers: noStore })
  } catch (err) {
    return authError(err)
  }
}

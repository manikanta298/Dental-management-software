// Password change and reset for staff (routes in apps/api/src/routes/auth).

import { prisma } from './prisma'
import { AuthError, hashToken, newOpaqueToken, appBaseUrl } from './jwt-auth'
import { PasswordPolicyError, assertPasswordAllowed } from './password-policy.server'
import { sendPasswordResetEmail } from './email-helpers'
import { logger } from './logger'

/** A reset link is valid for an hour. */
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000

/** Who a reset token belongs to, while it is still valid and unused. */
export async function userIdForResetToken(token: string): Promise<string | null> {
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { userId: true, expiresAt: true, usedAt: true },
  })
  if (!row || row.usedAt || row.expiresAt <= new Date()) return null
  return row.userId
}

async function hospitalOf(userId: string): Promise<string | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { hospitalId: true } })
  return user?.hospitalId ?? null
}

/**
 * Before a new password is set: it must follow the clinic's rules, and a change
 * must actually change it. Throws an AuthError (400) otherwise.
 */
export async function checkNewPassword(args: {
  kind: 'change' | 'reset'
  userId: string | null
  newPassword: unknown
  currentPassword?: unknown
}): Promise<void> {
  const { kind, userId, newPassword, currentPassword } = args
  if (!userId || typeof newPassword !== 'string') return

  if (kind === 'change' && newPassword === currentPassword) {
    throw new AuthError(
      400,
      'Choose a password different from your current one.',
      'PASSWORD_UNCHANGED'
    )
  }

  const hospitalId = await hospitalOf(userId)
  if (!hospitalId) return
  try {
    await assertPasswordAllowed(hospitalId, newPassword)
  } catch (err) {
    if (err instanceof PasswordPolicyError) throw new AuthError(400, err.message, err.code)
    throw err
  }
}

/**
 * Create a one-time reset token for an active user of an active clinic and
 * email the link. Returns without saying whether the account exists, so nobody
 * learns which emails have accounts.
 */
export async function sendResetLink(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      name: true,
      email: true,
      hospitalId: true,
      hospital: { select: { isActive: true } },
    },
  })
  if (!user?.isActive || !user.hospital?.isActive) {
    logger.info({ userId }, '[auth] password reset not sent: account inactive')
    return
  }

  const token = newOpaqueToken()
  await prisma.passwordResetToken.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    },
  })
  await sendPasswordResetEmail({
    hospitalId: user.hospitalId,
    to: user.email,
    userName: user.name,
    url: `${appBaseUrl()}/reset-password?token=${encodeURIComponent(token)}`,
    token,
  })
}

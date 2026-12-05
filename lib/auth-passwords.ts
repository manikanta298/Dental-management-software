import { createHash, randomBytes } from 'crypto'
import { prisma } from './prisma'

export function hashPasswordResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Create a single-use, one-hour password reset token. Only its hash is stored. */
export async function createPasswordResetToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await prisma.verificationToken.deleteMany({ where: { identifier: userId } })
  await prisma.verificationToken.create({
    data: {
      identifier: userId,
      token: hashPasswordResetToken(token),
      expires: new Date(Date.now() + 60 * 60 * 1000),
    },
  })
  return token
}

/** Resolve a reset token only while it is valid and unused. */
export async function userIdForResetToken(token: string): Promise<string | null> {
  if (!token || token.length > 200) return null
  const row = await prisma.verificationToken.findFirst({
    where: { token: hashPasswordResetToken(token), expires: { gt: new Date() } },
    select: { identifier: true },
  })
  return row?.identifier ?? null
}

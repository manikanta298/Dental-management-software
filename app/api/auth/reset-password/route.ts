import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { userIdForResetToken, hashPasswordResetToken } from '@/lib/auth-passwords'
import { isSingleAdminEmail } from '@/lib/single-admin'
import { assertPasswordAllowed, PasswordPolicyError } from '@/lib/password-policy.server'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

const schema = z.object({ token: z.string().min(20), newPassword: z.string().min(8).max(128) })

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) return NextResponse.json({ error: 'Invalid reset request' }, { status: 400 })
  const limit = await checkRateLimit(
    `password-reset-complete:${getClientIp(req)}`,
    10,
    60 * 60 * 1000
  )
  if (!limit.allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  const userId = await userIdForResetToken(parsed.data.token)
  if (!userId)
    return NextResponse.json(
      { error: 'This link has expired or was already used', code: 'INVALID_TOKEN' },
      { status: 400 }
    )
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      hospitalId: true,
      isActive: true,
      hospital: { select: { isActive: true } },
    },
  })
  if (!user?.isActive || !user.hospital?.isActive || !isSingleAdminEmail(user.email))
    return NextResponse.json(
      { error: 'Invalid reset request', code: 'INVALID_TOKEN' },
      { status: 400 }
    )
  try {
    await assertPasswordAllowed(user.hospitalId, parsed.data.newPassword)
  } catch (error) {
    if (error instanceof PasswordPolicyError)
      return NextResponse.json({ error: error.message, code: error.code }, { status: 400 })
    throw error
  }
  const password = await bcrypt.hash(parsed.data.newPassword, 10)
  const consumed = await prisma.$transaction(async (tx) => {
    const result = await tx.verificationToken.deleteMany({
      where: {
        identifier: userId,
        token: hashPasswordResetToken(parsed.data.token),
        expires: { gt: new Date() },
      },
    })
    if (result.count !== 1) return false
    await tx.user.update({
      where: { id: userId },
      data: { password, mustChangePassword: false, authVersion: { increment: 1 } },
    })
    return true
  })
  if (!consumed)
    return NextResponse.json(
      { error: 'This link has expired or was already used', code: 'INVALID_TOKEN' },
      { status: 400 }
    )
  return NextResponse.json({ success: true })
}

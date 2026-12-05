import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { getServerSession, signStaffToken, STAFF_AUTH_COOKIE } from '@/lib/auth'
import { assertPasswordAllowed, PasswordPolicyError } from '@/lib/password-policy.server'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
})

export async function POST(req: NextRequest) {
  const session = await getServerSession()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const limit = await checkRateLimit(
    `password-change:${session.user.id}:${getClientIp(req)}`,
    5,
    5 * 60 * 1000
  )
  if (!limit.allowed)
    return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 })
  const parsed = schema.safeParse(await req.json())
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid password format' }, { status: 400 })
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { staff: true },
  })
  if (!user?.password || !(await bcrypt.compare(parsed.data.currentPassword, user.password))) {
    return NextResponse.json(
      { error: 'Current password is incorrect', code: 'INVALID_PASSWORD' },
      { status: 400 }
    )
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return NextResponse.json(
      { error: 'Choose a different password', code: 'PASSWORD_UNCHANGED' },
      { status: 400 }
    )
  }
  try {
    await assertPasswordAllowed(user.hospitalId, parsed.data.newPassword)
  } catch (error) {
    if (error instanceof PasswordPolicyError)
      return NextResponse.json({ error: error.message, code: error.code }, { status: 400 })
    throw error
  }
  const password = await bcrypt.hash(parsed.data.newPassword, 10)
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { password, mustChangePassword: false, authVersion: { increment: 1 } },
  })
  const token = await signStaffToken({
    id: updated.id,
    email: updated.email,
    name: updated.name,
    role: updated.role,
    staffId: user.staff?.id,
    hospitalId: updated.hospitalId,
    isHospitalAdmin: updated.isHospitalAdmin,
    authVersion: updated.authVersion,
  })
  const response = NextResponse.json({ success: true })
  response.cookies.set(STAFF_AUTH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 8 * 60 * 60,
  })
  return response
}

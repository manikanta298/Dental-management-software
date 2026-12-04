import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { signStaffToken, STAFF_AUTH_COOKIE } from '@/lib/auth'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { isSingleAdminEmail } from '@/lib/single-admin'
import { verifyTemporaryAdminPassword } from '@/lib/temporary-admin-auth'
import { recordSignIn } from '@/lib/audit-log'
import { clientAddress } from '@/lib/trusted-proxies'
import { translateError } from '@/lib/i18n/api-messages'

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(128),
})

export async function POST(req: NextRequest) {
  try {
    const parsed = schema.safeParse(await req.json())
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 400 })
    }

    const email = parsed.data.email.trim().toLowerCase()
    if (!isSingleAdminEmail(email)) {
      return NextResponse.json(
        { error: await translateError('Invalid credentials') },
        { status: 401 }
      )
    }

    const limit = await checkRateLimit(
      `staff-login:${getClientIp(req)}:${email}`,
      5,
      5 * 60 * 1000
    )
    if (!limit.allowed) {
      return NextResponse.json(
        { error: await translateError('Too many attempts. Please try again later.') },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(limit.retryAfterMs / 1000)) } }
      )
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { staff: true, hospital: true },
    })
    if (!user || !user.isActive || !user.hospital?.isActive) {
      return NextResponse.json(
        { error: await translateError('Invalid credentials') },
        { status: 401 }
      )
    }

    // The temporary password is an environment-only alternative for the
    // existing allowlisted administrator. It does not update User.password,
    // create accounts, or change clinic/user permissions. Normal bcrypt
    // password login remains available so SMTP-based reset can be used later.
    const [databasePasswordValid, temporaryPasswordValid] = await Promise.all([
      user.password
        ? bcrypt.compare(parsed.data.password, user.password)
        : Promise.resolve(false),
      Promise.resolve(verifyTemporaryAdminPassword(parsed.data.password)),
    ])
    if (!databasePasswordValid && !temporaryPasswordValid) {
      return NextResponse.json(
        { error: await translateError('Invalid credentials') },
        { status: 401 }
      )
    }

    const token = await signStaffToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      staffId: user.staff?.id,
      hospitalId: user.hospitalId,
      isHospitalAdmin: user.isHospitalAdmin,
      authVersion: user.authVersion,
    })
    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        hospitalId: user.hospitalId,
        staffId: user.staff?.id,
        mustChangePassword: user.mustChangePassword,
      },
      ...(user.mustChangePassword ? { passwordChangeRequired: true } : {}),
    })
    response.cookies.set(STAFF_AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60,
    })
    await recordSignIn(prisma, {
      hospitalId: user.hospitalId,
      userId: user.id,
      entityType: 'User',
      entityId: user.id,
      label: user.name,
      source: 'web',
      ipAddress: clientAddress(req.headers),
      userAgent: req.headers.get('user-agent'),
    })
    return response
  } catch {
    return NextResponse.json(
      { error: await translateError('Authentication failed') },
      { status: 500 }
    )
  }
}

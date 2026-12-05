import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'
import { isSingleAdminEmail } from '@/lib/single-admin'
import { createPasswordResetToken } from '@/lib/auth-passwords'
import { sendPasswordResetEmail } from '@/lib/email-helpers'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'

const schema = z.object({ email: z.string().email(), redirectTo: z.string().optional() })

export async function POST(req: NextRequest) {
  const parsed = schema.safeParse(await req.json())
  if (!parsed.success) return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
  const email = parsed.data.email.trim().toLowerCase()
  const limit = await checkRateLimit(
    `password-reset:${getClientIp(req)}:${email}`,
    3,
    60 * 60 * 1000
  )
  if (!limit.allowed) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      hospitalId: true,
      isActive: true,
      hospital: { select: { isActive: true } },
    },
  })
  if (user?.isActive && user.hospital?.isActive && isSingleAdminEmail(user.email)) {
    const token = await createPasswordResetToken(user.id)
    const base =
      process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin
    const url = new URL('/reset-password', base)
    url.searchParams.set('token', token)
    await sendPasswordResetEmail({
      hospitalId: user.hospitalId,
      to: user.email,
      userName: user.name,
      url: url.toString(),
      token,
    })
  }
  return NextResponse.json({ success: true })
}

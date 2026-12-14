import { NextResponse, type NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { assertSameOrigin } from '@/lib/jwt-auth'
import { sendResetLink } from '@/lib/auth-passwords'
import { authError, limit, noStore, readJson } from '@/lib/auth-http'
import { logger } from '@/lib/logger'

// Forgot password. The answer is the same whether or not the email has an account.
export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request)
    await limit(request, 'request-password-reset', 3)

    const body = await readJson(request)
    const email = typeof body.email === 'string' ? body.email.trim() : ''
    if (email) {
      const user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
        select: { id: true },
      })
      if (user) {
        try {
          await sendResetLink(user.id)
        } catch (err) {
          logger.error({ err }, '[auth] could not send password reset email')
        }
      }
    }
    return NextResponse.json({ status: true }, { headers: noStore })
  } catch (err) {
    return authError(err)
  }
}

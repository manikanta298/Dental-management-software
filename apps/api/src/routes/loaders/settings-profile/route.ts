// Was the server logic of app/(dashboard)/settings/profile/page.tsx.
import { getServerSession } from '@/lib/auth'
import { getPasswordPolicy } from '@/lib/password-policy.server'
import { prisma } from '@/lib/prisma'
import { loaderResponse } from '../../../loader-result'

export async function GET() {
  const session = await getServerSession()
  if (!session?.user?.id) {
    return loaderResponse({ redirect: '/login' })
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      email: true,
      locale: true,
      hospitalId: true,
      hospital: { select: { locale: true, currency: true } },
    },
  })

  if (!user) {
    return loaderResponse({ redirect: '/login' })
  }

  return loaderResponse({
    data: {
      name: user.name ?? '',
      email: user.email ?? '',
      locale: user.locale,
      hospitalLocale: user.hospital?.locale ?? null,
      currency: user.hospital?.currency ?? 'INR',
      policy: await getPasswordPolicy(user.hospitalId),
    },
  })
}

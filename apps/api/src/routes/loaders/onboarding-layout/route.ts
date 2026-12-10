// Was the server logic of app/(onboarding)/layout.tsx.
import { getServerSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { loaderResponse } from '../../../loader-result'

export async function GET() {
  const session = await getServerSession()
  if (!session?.user) {
    return loaderResponse({ redirect: '/login' })
  }

  // As the dashboard: a password set by an admin or an import comes first.
  const account = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { mustChangePassword: true },
  })
  if (account?.mustChangePassword) {
    return loaderResponse({ redirect: '/change-password' })
  }

  const hospitalId = (session.user as { hospitalId?: string }).hospitalId
  const hospital = hospitalId
    ? await prisma.hospital.findUnique({
        where: { id: hospitalId },
        select: { currency: true, onboardingCompleted: true },
      })
    : null

  // Set up already: nothing to do here.
  if (hospital?.onboardingCompleted) {
    return loaderResponse({ redirect: '/dashboard' })
  }

  return loaderResponse({ data: { currency: hospital?.currency || 'INR' } })
}

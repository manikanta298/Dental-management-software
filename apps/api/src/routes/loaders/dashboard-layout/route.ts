// Was the server logic of app/(dashboard)/layout.tsx.
import { getServerSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { loaderResponse } from '../../../loader-result'

export async function GET() {
  const session = await getServerSession()

  if (!session?.user) {
    return loaderResponse({ redirect: '/login' })
  }

  // A password set by an admin or an import must be replaced before anything
  // else. Read from the database: the session caches the user for minutes.
  const account = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { mustChangePassword: true },
  })
  if (account?.mustChangePassword) {
    return loaderResponse({ redirect: '/change-password' })
  }

  const hospitalId = (session.user as { hospitalId?: string }).hospitalId

  // Fetch hospital info
  const hospital = hospitalId
    ? await prisma.hospital.findUnique({
        where: { id: hospitalId },
        select: {
          name: true,
          plan: true,
          logo: true,
          currency: true,
          onboardingCompleted: true,
        },
      })
    : null

  // A clinic that hasn't finished setup goes to the wizard. It lives in its own
  // route group, app/(onboarding), so it isn't rendered through this layout:
  // inside it, this redirect sent /onboarding to itself (#117).
  if (hospital && !hospital.onboardingCompleted) {
    return loaderResponse({ redirect: '/onboarding' })
  }

  const su = session.user as { name?: string; email?: string; role?: string }
  const user = {
    name: su.name || 'User',
    email: su.email || '',
    role: su.role || 'RECEPTIONIST',
  }

  const hospitalInfo = hospital
    ? {
        name: hospital.name,
        plan: hospital.plan,
        logo: hospital.logo,
      }
    : undefined

  return loaderResponse({
    data: { currency: hospital?.currency || 'INR', user, hospital: hospitalInfo ?? null },
  })
}

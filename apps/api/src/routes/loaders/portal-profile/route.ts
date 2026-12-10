// Was the server logic of app/portal/(secure)/profile/page.tsx.
import { getAuthenticatedPatient } from '@/lib/patient-auth'
import { prisma } from '@/lib/prisma'
import { loaderResponse } from '../../../loader-result'

export async function GET() {
  const authenticated = await getAuthenticatedPatient()
  if (!authenticated) {
    return loaderResponse({ redirect: '/portal/login' })
  }

  const patient = await prisma.patient.findUnique({
    where: { id: authenticated.id },
    select: {
      locale: true,
      hospital: { select: { locale: true, currency: true } },
    },
  })

  if (!patient) {
    return loaderResponse({ redirect: '/portal/login' })
  }

  return loaderResponse({
    data: {
      locale: patient.locale,
      hospitalLocale: patient.hospital?.locale ?? null,
      currency: patient.hospital?.currency ?? 'INR',
    },
  })
}

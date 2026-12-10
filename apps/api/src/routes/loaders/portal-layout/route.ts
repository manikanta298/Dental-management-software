// Was the server logic of app/portal/(secure)/layout.tsx.
import { getAuthenticatedPatient } from '@/lib/patient-auth'
import { prisma } from '@/lib/prisma'
import { loaderResponse } from '../../../loader-result'

export async function GET() {
  const patient = await getAuthenticatedPatient()

  if (!patient) {
    return loaderResponse({ redirect: '/portal/login' })
  }

  const hospital = await prisma.hospital.findUnique({
    where: { id: patient.hospitalId },
    select: {
      name: true,
      logo: true,
      phone: true,
      email: true,
      slug: true,
      currency: true,
    },
  })

  if (!hospital) {
    return loaderResponse({ redirect: '/portal/login' })
  }

  return loaderResponse({
    data: {
      currency: hospital.currency,
      patient: {
        name: `${patient.firstName} ${patient.lastName}`,
        patientId: patient.patientId,
        phone: patient.phone,
      },
      hospital: {
        name: hospital.name,
        logo: hospital.logo,
        slug: hospital.slug,
      },
    },
  })
}

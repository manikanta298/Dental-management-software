import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { signStaffToken, STAFF_AUTH_COOKIE } from '@/lib/auth'
import { checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { recordSignIn } from '@/lib/audit-log'
import { clientAddress } from '@/lib/trusted-proxies'

// This endpoint only grants a short-lived, read-only session to the seeded
// receptionist in the isolated demo clinic. It never accepts a user ID/email
// from the browser and is disabled unless explicitly enabled by the operator.
export async function GET() {
  return NextResponse.json({ enabled: process.env.DEMO_LOGIN_ENABLED === 'true' })
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin')
  const fetchSite = req.headers.get('sec-fetch-site')
  if ((origin && origin !== req.nextUrl.origin) || fetchSite === 'cross-site') {
    return NextResponse.json({ error: 'Cross-origin demo login is not allowed' }, { status: 403 })
  }

  if (process.env.DEMO_LOGIN_ENABLED !== 'true') {
    return NextResponse.json({ error: 'Demo login is not enabled' }, { status: 404 })
  }

  try {
    const limit = await checkRateLimit(`demo-login:${getClientIp(req)}`, 10, 10 * 60 * 1000)
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many demo login attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(limit.retryAfterMs / 1000)) } }
      )
    }

    const email = (process.env.DEMO_LOGIN_EMAIL || 'reception@demo-dental.com').trim().toLowerCase()
    // Provision the isolated demo clinic/receptionist on first use. The
    // configured email is never accepted from the request body.
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email },
        include: { staff: true, hospital: true },
      })
      if (existing) return existing

      const hospital = await tx.hospital.upsert({
        where: { slug: 'demo-dental-clinic' },
        update: {},
        create: {
          name: 'Demo Dental Clinic',
          slug: 'demo-dental-clinic',
          email: 'demo-clinic@demo-dental.com',
          city: 'Chennai',
          state: 'Tamil Nadu',
          isActive: true,
          onboardingCompleted: true,
        },
      })

      // A few fictional records make the demo useful immediately without
      // exposing or copying any real clinic's patient information.
      const patientCount = await tx.patient.count({ where: { hospitalId: hospital.id } })
      if (patientCount === 0) {
        await tx.patient.createMany({
          data: [
            {
              hospitalId: hospital.id,
              patientId: 'DEMO-PAT-001',
              firstName: 'Aarav',
              lastName: 'Sharma',
              phone: '9000000001',
              city: 'Chennai',
              state: 'Tamil Nadu',
            },
            {
              hospitalId: hospital.id,
              patientId: 'DEMO-PAT-002',
              firstName: 'Ananya',
              lastName: 'Reddy',
              phone: '9000000002',
              city: 'Chennai',
              state: 'Tamil Nadu',
            },
            {
              hospitalId: hospital.id,
              patientId: 'DEMO-PAT-003',
              firstName: 'Vihaan',
              lastName: 'Patel',
              phone: '9000000003',
              city: 'Chennai',
              state: 'Tamil Nadu',
            },
          ],
        })
      }

      return tx.user.create({
        data: {
          email,
          name: 'Demo Receptionist',
          password: '',
          role: 'RECEPTIONIST',
          hospitalId: hospital.id,
          isActive: true,
          isHospitalAdmin: false,
          mustChangePassword: false,
          staff: {
            create: {
              hospitalId: hospital.id,
              employeeId: 'DEMO-REC-001',
              firstName: 'Demo',
              lastName: 'Receptionist',
              phone: '9000000000',
              email,
            },
          },
        },
        include: { staff: true, hospital: true },
      })
    })

    if (
      !user ||
      !user.isActive ||
      user.role !== 'RECEPTIONIST' ||
      user.isHospitalAdmin ||
      user.mustChangePassword ||
      !user.staff?.isActive ||
      !user.hospital?.isActive ||
      user.hospital.slug !== 'demo-dental-clinic'
    ) {
      return NextResponse.json(
        { error: 'Demo receptionist account is not ready. Check the demo clinic configuration.' },
        { status: 503 }
      )
    }

    const token = await signStaffToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      staffId: user.staff.id,
      hospitalId: user.hospitalId,
      isHospitalAdmin: false,
      authVersion: user.authVersion,
      isDemo: true,
    })

    const response = NextResponse.json({
      success: true,
      demo: true,
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        hospitalName: user.hospital.name,
        isDemo: true,
      },
    })
    response.cookies.set(STAFF_AUTH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60,
    })

    await recordSignIn(prisma, {
      hospitalId: user.hospitalId,
      userId: user.id,
      entityType: 'User',
      entityId: user.id,
      label: user.name,
      source: 'demo',
      ipAddress: clientAddress(req.headers),
      userAgent: req.headers.get('user-agent'),
    })

    return response
  } catch {
    return NextResponse.json({ error: 'Unable to start the demo session' }, { status: 500 })
  }
}

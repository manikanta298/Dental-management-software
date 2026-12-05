import { randomInt } from 'crypto'
import { NextResponse } from 'next/server'
import { headers, cookies } from 'next/headers'
import { getStaffUserFromToken, STAFF_AUTH_COOKIE } from './auth'
import { prisma } from './prisma'
import { translateError } from './i18n/api-messages'
import { auditUserAgent, beginAuditActor } from './audit-context'
import { clientAddress } from './trusted-proxies'

export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED'
async function passwordChangeRequired() {
  return NextResponse.json(
    {
      error: await translateError('Choose a new password before continuing.'),
      code: PASSWORD_CHANGE_REQUIRED,
    },
    { status: 403 }
  )
}

/** Staff web requests use the HttpOnly JWT cookie; native clients use Bearer JWT. */
export async function getAuthenticatedHospital() {
  const actor = beginAuditActor()
  const requestHeaders = await headers()
  actor.ipAddress = clientAddress(requestHeaders) ?? undefined
  actor.userAgent = auditUserAgent(requestHeaders.get('user-agent'))

  const cookieToken = (await cookies()).get(STAFF_AUTH_COOKIE)?.value
  const authorization = requestHeaders.get('authorization')
  const bearerToken = authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined
  const token = cookieToken || bearerToken
  const user = token ? await getStaffUserFromToken(token) : null

  if (!user) {
    return {
      error: NextResponse.json({ error: await translateError('Unauthorized') }, { status: 401 }),
      user: null,
      hospitalId: null,
    }
  }
  if (user.mustChangePassword) {
    return { error: await passwordChangeRequired(), user: null, hospitalId: null }
  }

  const source = cookieToken ? 'web' : 'mobile'
  Object.assign(actor, { userId: user.id, hospitalId: user.hospitalId, source })
  const authenticatedUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    staffId: user.staffId,
    hospitalId: user.hospitalId,
    isHospitalAdmin: user.isHospitalAdmin,
    isDemo: user.isDemo,
  }
  return { error: null, user: authenticatedUser, hospitalId: user.hospitalId }
}

/**
 * Check if the user has one of the required roles.
 * Returns a 403 response if not authorized.
 */
export function requireRole(userRole: string, allowedRoles: string[]) {
  if (!allowedRoles.includes(userRole)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  return null
}

/**
 * Combined auth check: verifies authentication and role access.
 * Use in API route handlers for consistent auth + role checking.
 */
export async function requireAuthAndRole(allowedRoles?: string[]) {
  const { error, user, hospitalId } = await getAuthenticatedHospital()

  if (error || !user || !hospitalId) {
    return {
      error:
        error ||
        NextResponse.json({ error: await translateError('Unauthorized') }, { status: 401 }),
      user: null,
      hospitalId: null,
      session: null,
    }
  }

  if (allowedRoles) {
    // As requireRole, with the message in the requester's language.
    if (requireRole(user.role, allowedRoles)) {
      return {
        error: NextResponse.json({ error: await translateError('Forbidden') }, { status: 403 }),
        user: null,
        hospitalId: null,
        session: null,
      }
    }
  }

  return { error: null, user, hospitalId, session: { user } }
}

/**
 * Plan limits configuration
 */
export const PLAN_LIMITS = {
  FREE: {
    patientLimit: 100,
    staffLimit: 3,
    storageLimitMb: 500,
  },
  PROFESSIONAL: {
    patientLimit: -1, // Unlimited
    staffLimit: -1,
    storageLimitMb: -1,
  },
  ENTERPRISE: {
    patientLimit: -1,
    staffLimit: -1,
    storageLimitMb: -1,
  },
  SELF_HOSTED: {
    patientLimit: -1,
    staffLimit: -1,
    storageLimitMb: -1,
  },
}

/**
 * Get hospital with plan limits
 */
export async function getHospitalWithLimits(hospitalId: string) {
  return prisma.hospital.findUnique({
    where: { id: hospitalId },
    select: {
      id: true,
      name: true,
      slug: true,
      plan: true,
      patientLimit: true,
      staffLimit: true,
      storageLimitMb: true,
      isActive: true,
      onboardingCompleted: true,
    },
  })
}

/**
 * Check if hospital has reached patient limit
 */
export async function checkPatientLimit(
  hospitalId: string
): Promise<{ allowed: boolean; current: number; max: number }> {
  const hospital = await getHospitalWithLimits(hospitalId)

  if (!hospital) {
    return { allowed: false, current: 0, max: 0 }
  }

  // -1 means unlimited
  if (hospital.patientLimit === -1) {
    return { allowed: true, current: 0, max: -1 }
  }

  const currentPatients = await prisma.patient.count({
    where: { hospitalId },
  })

  return {
    allowed: currentPatients < hospital.patientLimit,
    current: currentPatients,
    max: hospital.patientLimit,
  }
}

/**
 * Check if hospital has reached staff limit
 */
export async function checkStaffLimit(
  hospitalId: string
): Promise<{ allowed: boolean; current: number; max: number }> {
  const hospital = await getHospitalWithLimits(hospitalId)

  if (!hospital) {
    return { allowed: false, current: 0, max: 0 }
  }

  // -1 means unlimited
  if (hospital.staffLimit === -1) {
    return { allowed: true, current: 0, max: -1 }
  }

  const currentStaff = await prisma.user.count({
    where: { hospitalId, isActive: true },
  })

  return {
    allowed: currentStaff < hospital.staffLimit,
    current: currentStaff,
    max: hospital.staffLimit,
  }
}

/**
 * Generate a unique slug from hospital name
 */
export async function generateUniqueSlug(name: string): Promise<string> {
  const baseSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  let slug = baseSlug
  let counter = 1

  while (await prisma.hospital.findUnique({ where: { slug } })) {
    slug = `${baseSlug}-${counter}`
    counter++
  }

  return slug
}

/**
 * Generate a random token for email verification or staff invites.
 * Uses the CSPRNG: Math.random() is predictable, and these tokens grant
 * access.
 */
export function generateToken(length = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let token = ''
  for (let i = 0; i < length; i++) {
    token += chars.charAt(randomInt(chars.length))
  }
  return token
}

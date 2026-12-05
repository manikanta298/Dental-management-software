import { cookies } from 'next/headers'
import { jwtVerify, SignJWT } from 'jose'
import bcrypt from 'bcryptjs'
import { prisma } from './prisma'
import { isSingleAdminEmail } from './single-admin'

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}
export function verifyPassword(data: { password: string; hash: string }): Promise<boolean> {
  return bcrypt.compare(data.password, data.hash)
}

export const STAFF_AUTH_COOKIE = 'staff-auth-token'
const STAFF_TOKEN_TTL = '8h'

function jwtSecret(): Uint8Array {
  const value = process.env.NEXTAUTH_SECRET
  if (!value) throw new Error('NEXTAUTH_SECRET is not configured')
  return new TextEncoder().encode(value)
}

export type StaffSessionUser = {
  id: string
  email: string
  name: string
  role: string
  staffId?: string
  hospitalId: string
  isHospitalAdmin: boolean
  mustChangePassword: boolean
  isDemo: boolean
}

export async function signStaffToken(user: {
  id: string
  email: string
  name: string
  role: string
  staffId?: string | null
  hospitalId: string
  isHospitalAdmin: boolean
  authVersion?: number
  isDemo?: boolean
}): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
    staffId: user.staffId ?? undefined,
    hospitalId: user.hospitalId,
    isHospitalAdmin: user.isHospitalAdmin,
    authVersion: user.authVersion ?? 0,
    isDemo: user.isDemo === true,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(user.isDemo ? '1h' : STAFF_TOKEN_TTL)
    .sign(jwtSecret())
}

/** Verify signature and re-check account, clinic and token version in MySQL. */
export async function getStaffUserFromToken(token: string): Promise<StaffSessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, jwtSecret(), { algorithms: ['HS256'] })
    if (typeof payload.sub !== 'string') return null
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        hospitalId: true,
        isHospitalAdmin: true,
        isActive: true,
        mustChangePassword: true,
        authVersion: true,
        staff: { select: { id: true, isActive: true } },
        hospital: { select: { isActive: true, slug: true } },
      },
    })
    const isDemo = payload.isDemo === true
    const demoAllowed =
      process.env.DEMO_LOGIN_ENABLED === 'true' &&
      user?.email ===
        (process.env.DEMO_LOGIN_EMAIL || 'reception@demo-dental.com').trim().toLowerCase() &&
      user?.role === 'RECEPTIONIST' &&
      user?.hospital?.slug === 'demo-dental-clinic' &&
      user?.isHospitalAdmin === false &&
      user?.mustChangePassword === false &&
      user?.staff?.isActive === true
    if (
      !user ||
      !user.isActive ||
      !user.hospital?.isActive ||
      (isDemo ? !demoAllowed : !isSingleAdminEmail(user.email)) ||
      (typeof payload.authVersion === 'number' ? payload.authVersion : 0) !== user.authVersion
    )
      return null
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      staffId: user.staff?.id,
      hospitalId: user.hospitalId,
      isHospitalAdmin: user.isHospitalAdmin,
      mustChangePassword: user.mustChangePassword,
      isDemo,
    }
  } catch {
    return null
  }
}

/** JWT-backed staff session lookup. */
export async function getServerSession() {
  const token = (await cookies()).get(STAFF_AUTH_COOKIE)?.value
  if (!token) return null
  const user = await getStaffUserFromToken(token)
  return user ? { user } : null
}

export async function getCurrentUser() {
  return (await getServerSession())?.user ?? null
}

export type AppSession = Awaited<ReturnType<typeof getServerSession>>

export function hasRole(userRole: string, allowedRoles: string[]): boolean {
  return allowedRoles.includes(userRole)
}
export const roleHierarchy: Record<string, number> = {
  ADMIN: 5,
  DOCTOR: 4,
  ACCOUNTANT: 3,
  RECEPTIONIST: 2,
  LAB_TECH: 1,
}
export function hasMinimumRole(userRole: string, minimumRole: string): boolean {
  return (roleHierarchy[userRole] || 0) >= (roleHierarchy[minimumRole] || 0)
}

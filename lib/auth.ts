import bcrypt from 'bcryptjs'
import { getSessionFromHeaders, type AppSession } from './jwt-auth'

// Staff/web authentication is JWT based: see lib/jwt-auth.ts. This module keeps
// the names the rest of the app imports (getServerSession, role helpers).
//
// The mobile Bearer JWT (apps/api/src/routes/auth/mobile-token + lib/api-helpers)
// and the patient OTP cookie (lib/patient-auth) are separate plain jose JWTs
// signed with NEXTAUTH_SECRET, and are unchanged.

// Passwords are bcrypt. Existing hashes keep working, so nobody has to reset.
export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10)
}
export function verifyPassword(data: { password: string; hash: string }): Promise<boolean> {
  return bcrypt.compare(data.password, data.hash)
}

export type { AppSession }

/**
 * Session lookup by request headers: `auth.api.getSession({ headers })`.
 * Kept in this shape because api-helpers, the page guard and many tests use it.
 */
export const auth = {
  api: {
    getSession: ({ headers }: { headers: Headers }): Promise<AppSession | null> =>
      getSessionFromHeaders(headers),
  },
}

// Read the staff/web session in a route handler or loader: { user, session } | null.
export async function getServerSession() {
  const { headers } = await import('next/headers')
  return getSessionFromHeaders(await headers())
}

// Helper: current staff user (web session) or null.
export async function getCurrentUser() {
  const session = await getServerSession()
  return session?.user ?? null
}

// Role helpers (unchanged — imported across the app).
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

import { randomBytes, createHash } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import { prisma } from './prisma'
import { recordSignIn } from './audit-log'

/**
 * Staff (web) authentication with JWTs.
 *
 * - Access token: a short-lived JWT (default 5 minutes) in the `dental_access`
 *   cookie. It carries who the user is and their role, so a request is
 *   authenticated by checking its signature, with no database read.
 * - Refresh token: a longer-lived JWT (default 8 hours) in `dental_refresh`.
 *   It is only honoured while its AuthSession row is live, and it rotates on
 *   every use. That row is what lets sign-out, password changes and account
 *   deactivation take effect, and a reused (stolen) refresh token revoke the
 *   whole session.
 * - When the access token has expired and a valid refresh token is present, the
 *   next request renews both cookies on its own (getSessionFromHeaders), so the
 *   browser never sees an expiry.
 *
 * Both cookies are HttpOnly and SameSite=Lax, so scripts cannot read them and
 * other sites cannot send them on cross-site POSTs. The mobile Bearer JWT
 * (/api/auth/mobile-token) and the patient-portal cookie are separate and
 * unchanged.
 */

export const ACCESS_COOKIE = 'dental_access'
export const REFRESH_COOKIE = 'dental_refresh'

const ISSUER = 'dental-erp'
const ACCESS_AUDIENCE = 'dental-erp:access'
const REFRESH_AUDIENCE = 'dental-erp:refresh'
// Requests already in flight when a refresh token rotates still carry the old
// one; it stays acceptable for this long.
const ROTATION_GRACE_MS = 30_000

export class AuthError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message)
  }
}

export function accessTtlSeconds(): number {
  return positiveInt(process.env.JWT_ACCESS_TTL_SECONDS, 5 * 60)
}
export function sessionTtlSeconds(): number {
  return positiveInt(process.env.JWT_REFRESH_TTL_SECONDS, 8 * 60 * 60)
}
function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : fallback
}

function secretFor(kind: 'access' | 'refresh'): Uint8Array {
  const name = kind === 'access' ? 'JWT_SECRET' : 'JWT_REFRESH_SECRET'
  const value = process.env[name]
  if (value && value.length >= 32) return new TextEncoder().encode(value)
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`${name} is not set (or shorter than 32 characters)`)
  }
  return new TextEncoder().encode(`dev-only-${kind}-secret-change-me-0123456789`)
}

export function appBaseUrl(): string {
  return (
    process.env.NEXTAUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://localhost:3000'
  ).replace(/\/$/, '')
}

// ── Session shape (what getServerSession() returns) ──────────────────────────

export interface SessionUser {
  id: string
  name: string
  email: string
  role: string
  hospitalId: string
  isHospitalAdmin: boolean
  staffId?: string
  image: string | null
  emailVerified: boolean
}
export interface AppSession {
  user: SessionUser
  session: { id: string; expiresAt: Date }
}

interface AccessClaims {
  sub: string
  sid: string
  name: string
  email: string
  role: string
  hospitalId: string
  isHospitalAdmin: boolean
  staffId?: string
}

// ── Tokens ───────────────────────────────────────────────────────────────────

export async function signAccessToken(user: SessionUser, sid: string): Promise<string> {
  const claims: Record<string, unknown> = {
    sid,
    name: user.name,
    email: user.email,
    role: user.role,
    hospitalId: user.hospitalId,
    isHospitalAdmin: user.isHospitalAdmin,
  }
  if (user.staffId) claims.staffId = user.staffId
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setAudience(ACCESS_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${accessTtlSeconds()}s`)
    .sign(secretFor('access'))
}

export async function signRefreshToken(sid: string, jti: string, expiresAt: Date): Promise<string> {
  return new SignJWT({ sid })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setAudience(REFRESH_AUDIENCE)
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(secretFor('refresh'))
}

export async function verifyAccessToken(token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretFor('access'), {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: ACCESS_AUDIENCE,
    })
    if (!payload.sub || typeof payload.sid !== 'string') return null
    return payload as unknown as AccessClaims
  } catch {
    return null
  }
}

async function verifyRefreshToken(token: string): Promise<{ sid: string; jti: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secretFor('refresh'), {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: REFRESH_AUDIENCE,
    })
    if (typeof payload.sid !== 'string' || typeof payload.jti !== 'string') return null
    return { sid: payload.sid, jti: payload.jti }
  } catch {
    return null
  }
}

export interface IssuedTokens {
  accessToken: string
  refreshToken: string
  session: AppSession
}

// ── Cookies ──────────────────────────────────────────────────────────────────

export function readCookie(header: string | null | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i < 1 || part.slice(0, i).trim() !== name) continue
    const raw = part.slice(i + 1).trim()
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  return undefined
}

export function hasAuthCookie(headers: Headers): boolean {
  const cookie = headers.get('cookie')
  return !!(readCookie(cookie, ACCESS_COOKIE) || readCookie(cookie, REFRESH_COOKIE))
}

interface CookieSpec {
  name: string
  value: string
  options: {
    httpOnly: boolean
    secure: boolean
    sameSite: 'lax'
    path: string
    maxAge: number
  }
}

export function authCookies(tokens: IssuedTokens): CookieSpec[] {
  const secure = appBaseUrl().startsWith('https://')
  const base = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' }
  const remaining = Math.max(
    1,
    Math.floor((tokens.session.session.expiresAt.getTime() - Date.now()) / 1000)
  )
  return [
    {
      name: ACCESS_COOKIE,
      value: tokens.accessToken,
      options: { ...base, maxAge: accessTtlSeconds() },
    },
    { name: REFRESH_COOKIE, value: tokens.refreshToken, options: { ...base, maxAge: remaining } },
  ]
}

export function clearedAuthCookies(): CookieSpec[] {
  const secure = appBaseUrl().startsWith('https://')
  const options = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: 0 }
  return [
    { name: ACCESS_COOKIE, value: '', options },
    { name: REFRESH_COOKIE, value: '', options },
  ]
}

/** Put the cookies on a response object (route handlers). */
export function applyCookies(
  response: {
    cookies: { set: (name: string, value: string, options: CookieSpec['options']) => unknown }
  },
  specs: CookieSpec[]
) {
  for (const c of specs) response.cookies.set(c.name, c.value, c.options)
  return response
}

// ── Users and sessions ───────────────────────────────────────────────────────

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
export const hashToken = sha256
export const newOpaqueToken = () => randomBytes(32).toString('base64url')

/** The signed-in user as a session sees them; null if the account or clinic is inactive. */
export async function loadSessionUser(userId: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      hospitalId: true,
      isHospitalAdmin: true,
      image: true,
      isActive: true,
      hospital: { select: { isActive: true } },
    },
  })
  if (!user || !user.isActive || !user.hospital || !user.hospital.isActive) return null
  const staff = await prisma.staff.findFirst({ where: { userId: user.id }, select: { id: true } })
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    hospitalId: user.hospitalId,
    isHospitalAdmin: user.isHospitalAdmin,
    staffId: staff?.id,
    image: user.image ?? null,
    emailVerified: true,
  }
}

/**
 * Start a session for a user whose identity has already been proven (password
 * or SSO). A disabled user or clinic cannot get one.
 */
export async function createSession(args: {
  userId: string
  ipAddress?: string | null
  userAgent?: string | null
}): Promise<IssuedTokens> {
  const user = await loadSessionUser(args.userId)
  if (!user) throw new AuthError(401, 'Account or clinic is inactive', 'ACCOUNT_INACTIVE')

  const expiresAt = new Date(Date.now() + sessionTtlSeconds() * 1000)
  const jti = randomBytes(16).toString('hex')
  const row = await prisma.authSession.create({
    data: {
      userId: user.id,
      refreshJti: jti,
      ipAddress: args.ipAddress ?? null,
      userAgent: args.userAgent ?? null,
      expiresAt,
    },
    select: { id: true },
  })

  await recordSignIn(prisma, {
    hospitalId: user.hospitalId,
    userId: user.id,
    entityType: 'User',
    entityId: user.id,
    label: user.name,
    source: 'web',
    ipAddress: args.ipAddress ?? undefined,
    userAgent: args.userAgent ?? undefined,
  })

  return {
    accessToken: await signAccessToken(user, row.id),
    refreshToken: await signRefreshToken(row.id, jti, expiresAt),
    session: { user, session: { id: row.id, expiresAt } },
  }
}

/**
 * Exchange a refresh token for new tokens, rotating it. Returns null when the
 * token is invalid, expired, revoked, or the account has been disabled. A
 * refresh token that was already rotated away (and is outside the grace
 * window) means it was copied: the whole session is revoked.
 */
export async function refreshSession(refreshToken: string): Promise<IssuedTokens | null> {
  const claims = await verifyRefreshToken(refreshToken)
  if (!claims) return null

  const row = await prisma.authSession.findUnique({ where: { id: claims.sid } })
  const now = new Date()
  if (!row || row.revokedAt || row.expiresAt <= now) return null

  const isCurrent = claims.jti === row.refreshJti
  const isGraceful =
    !isCurrent &&
    claims.jti === row.prevRefreshJti &&
    !!row.prevValidUntil &&
    row.prevValidUntil > now
  if (!isCurrent && !isGraceful) {
    await prisma.authSession.update({ where: { id: row.id }, data: { revokedAt: now } })
    return null
  }

  const user = await loadSessionUser(row.userId)
  if (!user) {
    await prisma.authSession.update({ where: { id: row.id }, data: { revokedAt: now } })
    return null
  }

  let jti = row.refreshJti
  if (isCurrent) {
    jti = randomBytes(16).toString('hex')
    await prisma.authSession.update({
      where: { id: row.id },
      data: {
        refreshJti: jti,
        prevRefreshJti: row.refreshJti,
        prevValidUntil: new Date(now.getTime() + ROTATION_GRACE_MS),
        lastUsedAt: now,
      },
    })
  }

  return {
    accessToken: await signAccessToken(user, row.id),
    refreshToken: await signRefreshToken(row.id, jti, row.expiresAt),
    session: { user, session: { id: row.id, expiresAt: row.expiresAt } },
  }
}

export async function revokeSession(sid: string): Promise<void> {
  await prisma.authSession.updateMany({
    where: { id: sid, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

/** End every session of a user, optionally keeping one (the one making a change). */
export async function revokeUserSessions(userId: string, exceptSid?: string): Promise<void> {
  await prisma.authSession.deleteMany({
    where: { userId, ...(exceptSid ? { id: { not: exceptSid } } : {}) },
  })
}

/** Remove sessions that can no longer be used. Called opportunistically on sign-in. */
export async function purgeExpiredSessions(): Promise<void> {
  await prisma.authSession.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: new Date() } },
        { revokedAt: { lt: new Date(Date.now() - 86_400_000) } },
      ],
    },
  })
}

function sessionFromClaims(claims: AccessClaims): AppSession {
  return {
    user: {
      id: claims.sub,
      name: claims.name,
      email: claims.email,
      role: claims.role,
      hospitalId: claims.hospitalId,
      isHospitalAdmin: !!claims.isHospitalAdmin,
      staffId: claims.staffId,
      image: null,
      emailVerified: true,
    },
    session: { id: claims.sid, expiresAt: new Date(0) },
  }
}

/** Set renewed cookies on the current response, where there is one (inside a request). */
async function setCookiesOnCurrentResponse(tokens: IssuedTokens): Promise<void> {
  try {
    const { cookies } = await import('next/headers')
    const jar = await cookies()
    for (const c of authCookies(tokens)) jar.set(c.name, c.value, c.options)
  } catch {
    // Not inside a request (a script or test): nothing to set.
  }
}

/**
 * The signed-in staff user for a request, or null. A valid access token is
 * enough on its own. If it has expired but the refresh token is good, both are
 * renewed here and the new cookies go out with the response.
 */
export async function getSessionFromHeaders(headers: Headers): Promise<AppSession | null> {
  const cookie = headers.get('cookie')

  const access = readCookie(cookie, ACCESS_COOKIE)
  if (access) {
    const claims = await verifyAccessToken(access)
    if (claims) return sessionFromClaims(claims)
  }

  const refresh = readCookie(cookie, REFRESH_COOKIE)
  if (!refresh) return null
  const tokens = await refreshSession(refresh)
  if (!tokens) return null
  await setCookiesOnCurrentResponse(tokens)
  return tokens.session
}

/** The session a request's cookies belong to (even if the access token has expired), for sign-out. */
export async function sessionIdFromHeaders(headers: Headers): Promise<string | undefined> {
  const cookie = headers.get('cookie')
  const access = readCookie(cookie, ACCESS_COOKIE)
  if (access) {
    const claims = await verifyAccessToken(access)
    if (claims) return claims.sid
  }
  const refresh = readCookie(cookie, REFRESH_COOKIE)
  if (refresh) return (await verifyRefreshToken(refresh))?.sid
  return undefined
}

// ── Request helpers for the auth routes ──────────────────────────────────────

/** Reject a browser request that came from another site (defence in depth on top of SameSite). */
export function assertSameOrigin(request: { headers: Headers; nextUrl: URL }): void {
  const origin = request.headers.get('origin')
  if (!origin) return // not a browser (curl, server-to-server)
  const allowed = new Set([request.nextUrl.origin, new URL(appBaseUrl()).origin])
  if (!allowed.has(origin)) throw new AuthError(403, 'Invalid origin', 'INVALID_ORIGIN')
}

/** A relative path only: stops a login link redirecting to another site. */
export function safeRedirectPath(value: unknown, fallback = '/dashboard'): string {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback
  return value
}

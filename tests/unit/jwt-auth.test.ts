// @vitest-environment node
// Staff JWT authentication: tokens, sessions, rotation and revocation (lib/jwt-auth).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  staff: { findFirst: vi.fn() },
  session: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  recordSignIn: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: { user: h.user, staff: h.staff, authSession: h.session },
}))
vi.mock('@/lib/audit-log', () => ({ recordSignIn: h.recordSignIn }))

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  AuthError,
  assertSameOrigin,
  authCookies,
  clearedAuthCookies,
  createSession,
  getSessionFromHeaders,
  hasAuthCookie,
  readCookie,
  refreshSession,
  revokeUserSessions,
  safeRedirectPath,
  sessionIdFromHeaders,
  verifyAccessToken,
} from '@/lib/jwt-auth'

const dbUser = {
  id: 'u1',
  name: 'Asha Rao',
  email: 'asha@clinic.test',
  role: 'DOCTOR',
  hospitalId: 'h1',
  isHospitalAdmin: false,
  image: null,
  isActive: true,
  hospital: { isActive: true },
}
const cookieHeader = (t: { accessToken?: string; refreshToken?: string }) =>
  new Headers({
    cookie: [
      t.accessToken && `${ACCESS_COOKIE}=${t.accessToken}`,
      t.refreshToken && `${REFRESH_COOKIE}=${t.refreshToken}`,
    ]
      .filter(Boolean)
      .join('; '),
  })

let liveRow: Record<string, any>
async function signedIn() {
  h.session.create.mockImplementation(async ({ data }: any) => {
    liveRow = { id: 'sess1', revokedAt: null, prevRefreshJti: null, prevValidUntil: null, ...data }
    return { id: 'sess1' }
  })
  return createSession({ userId: 'u1', ipAddress: '1.2.3.4', userAgent: 'UA' })
}

beforeEach(() => {
  vi.resetAllMocks()
  h.user.findUnique.mockResolvedValue(dbUser)
  h.staff.findFirst.mockResolvedValue({ id: 'staff1' })
  h.session.findUnique.mockImplementation(async () => liveRow)
  h.session.update.mockImplementation(async ({ data }: any) => Object.assign(liveRow, data))
})
afterEach(() => vi.useRealTimers())

describe('createSession', () => {
  it('issues an access and a refresh token and records the sign-in', async () => {
    const t = await signedIn()
    const claims = await verifyAccessToken(t.accessToken)
    expect(claims).toMatchObject({
      sub: 'u1',
      sid: 'sess1',
      role: 'DOCTOR',
      hospitalId: 'h1',
      staffId: 'staff1',
      email: 'asha@clinic.test',
    })
    expect(t.refreshToken.split('.')).toHaveLength(3)
    expect(h.session.create.mock.calls[0][0].data).toMatchObject({
      userId: 'u1',
      ipAddress: '1.2.3.4',
      userAgent: 'UA',
    })
    expect(h.recordSignIn).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ userId: 'u1', source: 'web', hospitalId: 'h1' })
    )
    expect(t.session.user).not.toHaveProperty('password')
  })

  it.each([
    ['a disabled user', { isActive: false }],
    ['a disabled clinic', { hospital: { isActive: false } }],
    ['a user without a clinic', { hospital: null }],
  ])('refuses %s', async (_label, patch) => {
    h.user.findUnique.mockResolvedValue({ ...dbUser, ...patch })
    await expect(createSession({ userId: 'u1' })).rejects.toMatchObject({
      status: 401,
      code: 'ACCOUNT_INACTIVE',
    })
    expect(h.session.create).not.toHaveBeenCalled()
  })
})

describe('getSessionFromHeaders', () => {
  it('reads the user from a valid access token without touching the database', async () => {
    const t = await signedIn()
    h.user.findUnique.mockClear()
    const session = await getSessionFromHeaders(cookieHeader({ accessToken: t.accessToken }))
    expect(session?.user).toMatchObject({
      id: 'u1',
      role: 'DOCTOR',
      hospitalId: 'h1',
      staffId: 'staff1',
      isHospitalAdmin: false,
    })
    expect(h.user.findUnique).not.toHaveBeenCalled()
    expect(h.session.findUnique).not.toHaveBeenCalled()
  })

  it('is null without cookies, or with a tampered token', async () => {
    expect(await getSessionFromHeaders(new Headers())).toBeNull()
    const t = await signedIn()
    const forged = t.accessToken.slice(0, -4) + 'AAAA'
    expect(await getSessionFromHeaders(cookieHeader({ accessToken: forged }))).toBeNull()
  })

  it('renews an expired access token from the refresh token', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const t = await signedIn()
    vi.setSystemTime(Date.now() + 6 * 60_000) // past the 5 minute access lifetime
    expect(await verifyAccessToken(t.accessToken)).toBeNull()

    const session = await getSessionFromHeaders(cookieHeader(t))
    expect(session?.user.id).toBe('u1')
    expect(h.session.update).toHaveBeenCalledOnce() // the refresh token rotated
  })

  it('an access token signed with the wrong secret is refused', async () => {
    const { SignJWT } = await import('jose')
    const bad = await new SignJWT({ sid: 's', role: 'ADMIN', hospitalId: 'h1' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('u1')
      .setIssuer('dental-erp')
      .setAudience('dental-erp:access')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('x'.repeat(40)))
    expect(await getSessionFromHeaders(cookieHeader({ accessToken: bad }))).toBeNull()
  })

  it('does not accept a refresh token as an access token', async () => {
    const t = await signedIn()
    expect(await verifyAccessToken(t.refreshToken)).toBeNull()
  })
})

describe('refreshSession', () => {
  it('rotates the refresh token and keeps the session’s end time', async () => {
    const t = await signedIn()
    const firstJti = liveRow.refreshJti
    const next = await refreshSession(t.refreshToken)
    expect(next).not.toBeNull()
    expect(liveRow.refreshJti).not.toBe(firstJti)
    expect(liveRow.prevRefreshJti).toBe(firstJti)
    expect(next!.session.session.expiresAt.getTime()).toBe(liveRow.expiresAt.getTime())
    expect(next!.refreshToken).not.toBe(t.refreshToken)
  })

  it('accepts the previous token briefly (requests already in flight)', async () => {
    const t = await signedIn()
    await refreshSession(t.refreshToken) // rotates; t.refreshToken is now the previous one
    const again = await refreshSession(t.refreshToken)
    expect(again).not.toBeNull()
    expect(liveRow.revokedAt).toBeNull()
  })

  it('treats a reused old token as theft and revokes the whole session', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const t = await signedIn()
    const second = await refreshSession(t.refreshToken)
    vi.setSystemTime(Date.now() + 60_000) // grace window over
    expect(await refreshSession(t.refreshToken)).toBeNull()
    expect(liveRow.revokedAt).toBeInstanceOf(Date)
    // ...so even the legitimate newest token no longer works
    expect(await refreshSession(second!.refreshToken)).toBeNull()
  })

  it('refuses a revoked or expired session', async () => {
    const t = await signedIn()
    liveRow.revokedAt = new Date()
    expect(await refreshSession(t.refreshToken)).toBeNull()
    liveRow.revokedAt = null
    liveRow.expiresAt = new Date(Date.now() - 1000)
    expect(await refreshSession(t.refreshToken)).toBeNull()
  })

  it('revokes the session when the user or clinic has been disabled since', async () => {
    const t = await signedIn()
    h.user.findUnique.mockResolvedValue({ ...dbUser, isActive: false })
    expect(await refreshSession(t.refreshToken)).toBeNull()
    expect(liveRow.revokedAt).toBeInstanceOf(Date)
  })

  it('refuses garbage and tokens for another purpose', async () => {
    const t = await signedIn()
    expect(await refreshSession('not-a-jwt')).toBeNull()
    expect(await refreshSession(t.accessToken)).toBeNull()
  })
})

describe('cookies', () => {
  it('are HttpOnly, SameSite=Lax and scoped to the whole site', async () => {
    const t = await signedIn()
    const [access, refresh] = authCookies(t)
    for (const c of [access, refresh]) {
      expect(c.options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' })
    }
    expect(access.name).toBe(ACCESS_COOKIE)
    expect(access.options.maxAge).toBe(300)
    expect(refresh.options.maxAge).toBeGreaterThan(28_000) // about 8 hours
  })

  it('are Secure on an https site', async () => {
    vi.stubEnv('NEXTAUTH_URL', 'https://dental.example.com')
    const t = await signedIn()
    expect(authCookies(t).every((c) => c.options.secure)).toBe(true)
    vi.unstubAllEnvs()
  })

  it('clearing sets maxAge 0 on both', () => {
    expect(clearedAuthCookies().map((c) => [c.name, c.options.maxAge])).toEqual([
      [ACCESS_COOKIE, 0],
      [REFRESH_COOKIE, 0],
    ])
  })

  it('readCookie / hasAuthCookie', () => {
    expect(readCookie('a=1; dental_access=tok%20en; b=2', 'dental_access')).toBe('tok en')
    expect(readCookie('a=1', 'x')).toBeUndefined()
    expect(hasAuthCookie(new Headers({ cookie: 'dental_refresh=x' }))).toBe(true)
    expect(hasAuthCookie(new Headers({ cookie: 'other=x' }))).toBe(false)
  })
})

describe('sessionIdFromHeaders / revokeUserSessions', () => {
  it('finds the session from either cookie, even with an expired access token', async () => {
    const t = await signedIn()
    expect(await sessionIdFromHeaders(cookieHeader({ accessToken: t.accessToken }))).toBe('sess1')
    expect(await sessionIdFromHeaders(cookieHeader({ refreshToken: t.refreshToken }))).toBe('sess1')
    expect(await sessionIdFromHeaders(new Headers())).toBeUndefined()
  })

  it('revokeUserSessions can keep one session', async () => {
    await revokeUserSessions('u1', 'keep')
    expect(h.session.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', id: { not: 'keep' } },
    })
    await revokeUserSessions('u1')
    expect(h.session.deleteMany).toHaveBeenLastCalledWith({ where: { userId: 'u1' } })
  })
})

describe('request guards', () => {
  const req = (origin?: string) => ({
    headers: new Headers(origin ? { origin } : {}),
    nextUrl: new URL('http://localhost:3000/api/auth/x'),
  })

  it('accepts same-origin, configured-origin and non-browser requests; refuses other sites', () => {
    expect(() => assertSameOrigin(req())).not.toThrow()
    expect(() => assertSameOrigin(req('http://localhost:3000'))).not.toThrow()
    expect(() => assertSameOrigin(req('https://evil.example'))).toThrow(AuthError)
  })

  it('safeRedirectPath keeps redirects on this site', () => {
    expect(safeRedirectPath('/patients?x=1')).toBe('/patients?x=1')
    for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', undefined, 5]) {
      expect(safeRedirectPath(bad)).toBe('/dashboard')
    }
  })
})

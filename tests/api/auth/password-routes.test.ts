// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

import { createHash } from 'node:crypto'

const h = vi.hoisted(() => ({
  userFind: vi.fn(),
  userUpdate: vi.fn(),
  tx: vi.fn(),
  tokenFind: vi.fn(),
  tokenUpdate: vi.fn(),
  sessionDeleteMany: vi.fn(async () => ({ count: 1 })),
  getSession: vi.fn(),
  createSession: vi.fn(async () => ({
    accessToken: 'new-access',
    refreshToken: 'new-refresh',
    session: {},
  })),
  limit: vi.fn(async () => ({ allowed: true })),
}))
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: h.userFind, update: h.userUpdate },
    authSession: { deleteMany: h.sessionDeleteMany },
    passwordResetToken: { findUnique: h.tokenFind, update: h.tokenUpdate },
    $transaction: (ops: unknown[]) => h.tx(ops),
  },
}))
vi.mock('@/lib/jwt-auth', () => ({
  AuthError: class AuthError extends Error {
    constructor(
      public status: number,
      message: string,
      public code?: string
    ) {
      super(message)
    }
  },
  assertSameOrigin: () => {},
  hashToken: (v: string) => createHash('sha256').update(v).digest('hex'),
  getSessionFromHeaders: h.getSession,
  createSession: h.createSession,
  authCookies: (t: unknown) => [
    { name: 'dental_access', value: (t as any).accessToken, options: {} },
    { name: 'dental_refresh', value: (t as any).refreshToken, options: {} },
  ],
  applyCookies: (res: Response, specs: { name: string; value: string }[]) => {
    for (const c of specs) res.headers.append('set-cookie', `${c.name}=${c.value}`)
    return res
  },
}))
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: h.limit }))
vi.mock('@/lib/audit-context', () => ({
  runAsAuditActor: (_a: unknown, fn: () => unknown) => fn(),
  currentAuditActor: () => ({}),
  auditUserAgent: (ua: string | null) => ua,
}))
vi.mock('@/lib/password-policy.server', () => ({ assertPasswordAllowed: vi.fn() }))

import bcrypt from 'bcryptjs'
import { NextRequest } from 'next/server'
import { POST as resetPassword } from '@/apps/api/src/routes/auth/reset-password/route'
import { POST as changePassword } from '@/apps/api/src/routes/auth/change-password/route'
import { hashToken } from '@/lib/jwt-auth'

const post = (path: string, body: unknown, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  })

beforeEach(() => {
  vi.clearAllMocks()
  h.limit.mockResolvedValue({ allowed: true })
  h.tx.mockResolvedValue([])
})

describe('POST /api/auth/reset-password', () => {
  it('sets the new password, ends every session, and consumes the token', async () => {
    h.tokenFind.mockResolvedValue({
      userId: 'u1',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    })
    const res = await resetPassword(
      post('/api/auth/reset-password', { token: 'tok', newPassword: 'NewSecret1!' })
    )
    expect(res.status).toBe(200)
    expect(h.tx).toHaveBeenCalled()
    const ops = h.tx.mock.calls[0][0] as unknown[]
    expect(ops).toHaveLength(3)
  })

  it('refuses an invalid, expired or already-used token', async () => {
    h.tokenFind.mockResolvedValue(null)
    expect(
      (
        await resetPassword(
          post('/api/auth/reset-password', { token: 'bad', newPassword: 'NewSecret1!' })
        )
      ).status
    ).toBe(400)
    expect(h.tx).not.toHaveBeenCalled()
  })

  it('looks the token up by its hash, never the raw value', async () => {
    h.tokenFind.mockResolvedValue(null)
    await resetPassword(
      post('/api/auth/reset-password', { token: 'raw-token', newPassword: 'NewSecret1!' })
    )
    expect(h.tokenFind).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hashToken('raw-token') } })
    )
  })
})

describe('POST /api/auth/change-password', () => {
  const session = { user: { id: 'u1', hospitalId: 'h1' } }

  it('requires a session', async () => {
    h.getSession.mockResolvedValue(null)
    expect(
      (
        await changePassword(
          post('/api/auth/change-password', { currentPassword: 'a', newPassword: 'NewSecret1!' })
        )
      ).status
    ).toBe(401)
  })

  it('checks the current password before accepting a new one', async () => {
    h.getSession.mockResolvedValue(session)
    h.userFind.mockResolvedValue({ password: bcrypt.hashSync('Correct1!', 4) })
    const wrong = await changePassword(
      post('/api/auth/change-password', { currentPassword: 'nope', newPassword: 'NewSecret1!' })
    )
    expect(wrong.status).toBe(400)
    expect(h.tx).not.toHaveBeenCalled()

    const right = await changePassword(
      post('/api/auth/change-password', {
        currentPassword: 'Correct1!',
        newPassword: 'NewSecret1!',
      })
    )
    expect(right.status).toBe(200)
    expect(h.tx).toHaveBeenCalled()
  })

  it('issues a fresh session (new cookies) after a successful change', async () => {
    h.getSession.mockResolvedValue(session)
    h.userFind
      .mockResolvedValueOnce({ password: bcrypt.hashSync('Correct1!', 4) })
      .mockResolvedValueOnce({
        id: 'u1',
        name: 'Asha',
        email: 'a@c.test',
        role: 'DOCTOR',
        hospitalId: 'h1',
        isHospitalAdmin: false,
        image: null,
        isActive: true,
        hospital: { isActive: true },
      })
    const res = await changePassword(
      post('/api/auth/change-password', {
        currentPassword: 'Correct1!',
        newPassword: 'NewSecret1!',
      })
    )
    expect(res.headers.getSetCookie().length).toBe(2)
  })
})

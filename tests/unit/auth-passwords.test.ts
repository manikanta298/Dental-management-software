import { beforeEach, describe, expect, it, vi } from 'vitest'
const db = vi.hoisted(() => ({
  verificationToken: { create: vi.fn(), deleteMany: vi.fn(), findFirst: vi.fn() },
}))
vi.mock('@/lib/prisma', () => ({ prisma: db, default: db }))
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  userIdForResetToken,
} from '@/lib/auth-passwords'

beforeEach(() => vi.clearAllMocks())

describe('JWT password reset tokens', () => {
  it('stores only a hash of a cryptographically random token with a one-hour expiry', async () => {
    db.verificationToken.deleteMany.mockResolvedValue({ count: 0 })
    db.verificationToken.create.mockResolvedValue({})
    const token = await createPasswordResetToken('user-1')
    expect(token.length).toBeGreaterThan(30)
    expect(db.verificationToken.create).toHaveBeenCalledWith({
      data: {
        identifier: 'user-1',
        token: hashPasswordResetToken(token),
        expires: expect.any(Date),
      },
    })
    const expiry = db.verificationToken.create.mock.calls[0][0].data.expires as Date
    expect(expiry.getTime()).toBeGreaterThan(Date.now() + 59 * 60 * 1000)
  })

  it('resolves a valid unexpired token to its user id', async () => {
    db.verificationToken.findFirst.mockResolvedValue({ identifier: 'user-7' })
    expect(await userIdForResetToken('raw-token')).toBe('user-7')
    expect(db.verificationToken.findFirst).toHaveBeenCalledWith({
      where: { token: hashPasswordResetToken('raw-token'), expires: { gt: expect.any(Date) } },
      select: { identifier: true },
    })
  })

  it('returns null for unknown or malformed tokens', async () => {
    db.verificationToken.findFirst.mockResolvedValue(null)
    expect(await userIdForResetToken('unknown')).toBeNull()
    expect(await userIdForResetToken('')).toBeNull()
    expect(db.verificationToken.findFirst).toHaveBeenCalledTimes(1)
  })
})

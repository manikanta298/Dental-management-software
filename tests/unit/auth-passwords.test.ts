// Password change and reset for staff (lib/auth-passwords).
import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  token: { findUnique: vi.fn(), create: vi.fn() },
  assertAllowed: vi.fn(),
  sendEmail: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
  prisma: { user: h.user, passwordResetToken: h.token },
}))
vi.mock('@/lib/email-helpers', () => ({ sendPasswordResetEmail: h.sendEmail }))
vi.mock('@/lib/audit-log', () => ({ recordSignIn: vi.fn() }))
vi.mock('@/lib/password-policy.server', () => {
  class PasswordPolicyError extends Error {
    readonly code = 'PASSWORD_POLICY'
  }
  return { PasswordPolicyError, assertPasswordAllowed: h.assertAllowed }
})

import { AuthError, hashToken } from '@/lib/jwt-auth'
import { checkNewPassword, sendResetLink, userIdForResetToken } from '@/lib/auth-passwords'
import { PasswordPolicyError } from '@/lib/password-policy.server'

beforeEach(() => {
  vi.resetAllMocks()
  h.user.findUnique.mockResolvedValue({ hospitalId: 'h1' })
})

describe('checkNewPassword', () => {
  it('refuses a new password that breaks the clinic’s rules', async () => {
    h.assertAllowed.mockRejectedValue(new PasswordPolicyError('too short'))
    await expect(
      checkNewPassword({ kind: 'change', userId: 'u1', newPassword: 'x', currentPassword: 'y' })
    ).rejects.toMatchObject({ status: 400, code: 'PASSWORD_POLICY' })
    expect(h.assertAllowed).toHaveBeenCalledWith('h1', 'x')
  })

  it('applies the clinic’s rules on a reset too', async () => {
    h.assertAllowed.mockRejectedValue(new PasswordPolicyError('weak'))
    await expect(
      checkNewPassword({ kind: 'reset', userId: 'u1', newPassword: 'weak' })
    ).rejects.toBeInstanceOf(AuthError)
  })

  it('refuses a "change" to the same password', async () => {
    await expect(
      checkNewPassword({
        kind: 'change',
        userId: 'u1',
        newPassword: 'Same1234!',
        currentPassword: 'Same1234!',
      })
    ).rejects.toMatchObject({ status: 400, code: 'PASSWORD_UNCHANGED' })
    expect(h.assertAllowed).not.toHaveBeenCalled()
  })

  it('does nothing without a user or a string password', async () => {
    await checkNewPassword({ kind: 'reset', userId: null, newPassword: 'x' })
    await checkNewPassword({ kind: 'reset', userId: 'u1', newPassword: 123 })
    expect(h.assertAllowed).not.toHaveBeenCalled()
  })

  it('passes a password that follows the rules', async () => {
    h.assertAllowed.mockResolvedValue(undefined)
    await expect(
      checkNewPassword({
        kind: 'change',
        userId: 'u1',
        newPassword: 'Good-Pass-1',
        currentPassword: 'old',
      })
    ).resolves.toBeUndefined()
  })
})

describe('userIdForResetToken', () => {
  it('finds the user of an unexpired, unused token (looked up by hash)', async () => {
    h.token.findUnique.mockResolvedValue({
      userId: 'u7',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    })
    expect(await userIdForResetToken('abc')).toBe('u7')
    expect(h.token.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hashToken('abc') } })
    )
  })

  it('is null for an expired, used or unknown token', async () => {
    h.token.findUnique.mockResolvedValue({
      userId: 'u7',
      expiresAt: new Date(Date.now() - 1),
      usedAt: null,
    })
    expect(await userIdForResetToken('a')).toBeNull()
    h.token.findUnique.mockResolvedValue({
      userId: 'u7',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: new Date(),
    })
    expect(await userIdForResetToken('a')).toBeNull()
    h.token.findUnique.mockResolvedValue(null)
    expect(await userIdForResetToken('a')).toBeNull()
  })
})

describe('sendResetLink', () => {
  const active = {
    isActive: true,
    name: 'Asha',
    email: 'a@c.test',
    hospitalId: 'h1',
    hospital: { isActive: true },
  }

  it('stores only a hash of the token and emails a link to the reset page', async () => {
    h.user.findUnique.mockResolvedValue(active)
    h.token.create.mockResolvedValue({})
    await sendResetLink('u1')

    const stored = h.token.create.mock.calls[0][0].data
    const sent = h.sendEmail.mock.calls[0][0]
    expect(sent).toMatchObject({ hospitalId: 'h1', to: 'a@c.test', userName: 'Asha' })
    expect(sent.url).toContain(`/reset-password?token=${encodeURIComponent(sent.token)}`)
    expect(stored.tokenHash).toBe(hashToken(sent.token))
    expect(stored.tokenHash).not.toBe(sent.token)
    expect(stored.expiresAt.getTime() - Date.now()).toBeGreaterThan(59 * 60_000)
  })

  it('sends nothing to a deactivated user or clinic', async () => {
    h.user.findUnique.mockResolvedValue({ ...active, isActive: false })
    await sendResetLink('u1')
    h.user.findUnique.mockResolvedValue({ ...active, hospital: { isActive: false } })
    await sendResetLink('u1')
    expect(h.sendEmail).not.toHaveBeenCalled()
    expect(h.token.create).not.toHaveBeenCalled()
  })
})

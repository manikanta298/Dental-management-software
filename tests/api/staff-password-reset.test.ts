import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import prisma from '@/tests/__mocks__/prisma'

// Staff authentication uses JWTs; password changes and deactivation revoke old tokens by incrementing authVersion.

const mockAuth = vi.hoisted(() => ({ requireAuthAndRole: vi.fn() }))

vi.mock('@/lib/prisma', () => ({ prisma, default: prisma }))
vi.mock('@/lib/api-helpers', () => mockAuth)
vi.mock('bcryptjs', () => ({
  default: { hash: vi.fn().mockResolvedValue('$2b$10$reset-hash') },
}))

const { PATCH } = await import('@/app/api/staff/[id]/route')

function patch(body: Record<string, unknown>) {
  return PATCH(
    new NextRequest('http://localhost/api/staff/staff-1', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: 'staff-1' }) }
  )
}

describe('PATCH /api/staff/[id] — password reset', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // No saved password rules: the defaults apply.
    ;(prisma.setting.findMany as any).mockResolvedValue([])
    mockAuth.requireAuthAndRole.mockResolvedValue({
      error: null,
      hospitalId: 'h1',
      session: { user: { id: 'admin-1', role: 'ADMIN', hospitalId: 'h1' } },
    })
    ;(prisma.staff.findUnique as any).mockResolvedValue({
      id: 'staff-1',
      userId: 'user-9',
      firstName: 'Asha',
      lastName: 'Rao',
      user: { id: 'user-9' },
    })
    ;(prisma.user.update as any).mockResolvedValue({})
    ;(prisma.staff.update as any).mockResolvedValue({ id: 'staff-1' })
  })

  it('writes the new hash and invalidates existing JWTs', async () => {
    const res = await patch({ newPassword: 'NewSecret123!' })

    expect(res.status).toBe(200)
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: expect.objectContaining({ password: '$2b$10$reset-hash' }),
    })
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: expect.objectContaining({
        password: '$2b$10$reset-hash',
        mustChangePassword: true,
        authVersion: { increment: 1 },
      }),
    })
  })

  it('updates profile access without revoking tokens when password is unchanged', async () => {
    const res = await patch({ role: 'DOCTOR' })

    expect(res.status).toBe(200)
    expect(prisma.user.update).toHaveBeenCalled()
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: { role: 'DOCTOR' },
    })
  })

  it('increments authVersion on a password reset', async () => {
    await patch({ newPassword: 'NewSecret123!' })
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: expect.objectContaining({ authVersion: { increment: 1 } }),
    })
  })

  it('increments authVersion when a user is deactivated', async () => {
    const res = await patch({ isActive: false })

    expect(res.status).toBe(200)
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: expect.objectContaining({ isActive: false, authVersion: { increment: 1 } }),
    })
  })

  it('does not revoke JWTs when a user is reactivated', async () => {
    await patch({ isActive: true })
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: { isActive: true },
    })
  })

  it('makes the person choose their own password at next sign-in', async () => {
    await patch({ newPassword: 'NewSecret123!' })
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: expect.objectContaining({ mustChangePassword: true }),
    })
  })

  it('doesn’t make an admin change a password they set for themselves', async () => {
    ;(prisma.staff.findUnique as any).mockResolvedValue({
      id: 'staff-1',
      userId: 'admin-1',
      firstName: 'Admin',
      lastName: 'User',
      user: { id: 'admin-1' },
    })
    await patch({ newPassword: 'NewSecret123!' })
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'admin-1' },
      data: expect.objectContaining({ mustChangePassword: false }),
    })
  })

  it('refuses a password that breaks the clinic’s rules, changing nothing', async () => {
    ;(prisma.setting.findMany as any).mockResolvedValue([{ key: 'passwordMinLength', value: '16' }])
    const res = await patch({ newPassword: 'NewSecret123!' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({
      error: 'Password must be at least 16 characters.',
      code: 'PASSWORD_POLICY',
    })
    expect(prisma.user.update).not.toHaveBeenCalled()
  })
})

describe('DELETE /api/staff/[id] — deactivation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // No saved password rules: the defaults apply.
    ;(prisma.setting.findMany as any).mockResolvedValue([])
    mockAuth.requireAuthAndRole.mockResolvedValue({
      error: null,
      hospitalId: 'h1',
      session: { user: { id: 'admin-1', role: 'ADMIN', hospitalId: 'h1' } },
    })
    ;(prisma.staff.findUnique as any).mockResolvedValue({
      id: 'staff-1',
      userId: 'user-9',
      user: { id: 'user-9' },
    })
  })

  it('deactivates the user and increments authVersion in one transaction', async () => {
    // DELETE uses the array form of $transaction.
    ;(prisma.$transaction as any).mockImplementationOnce((ops: Promise<unknown>[]) =>
      Promise.all(ops)
    )
    const { DELETE } = await import('@/app/api/staff/[id]/route')
    const res = await DELETE(
      new NextRequest('http://localhost/api/staff/staff-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'staff-1' }) }
    )

    expect(res.status).toBe(200)
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-9' },
      data: { isActive: false, authVersion: { increment: 1 } },
    })
    expect(prisma.staff.update).toHaveBeenCalledWith({
      where: { id: 'staff-1' },
      data: { isActive: false },
    })
    expect(prisma.$transaction).toHaveBeenCalled()
  })
})

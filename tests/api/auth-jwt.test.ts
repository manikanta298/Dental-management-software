import { describe, it, expect, vi } from 'vitest'
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({ get: vi.fn() })) }))
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: vi.fn() } } }))
vi.mock('@/lib/single-admin', () => ({ isSingleAdminEmail: () => true }))
import { hashPassword, verifyPassword } from '@/lib/auth'

describe('JWT staff authentication password primitives', () => {
  it('hashes with bcrypt and verifies the password', async () => {
    const hash = await hashPassword('StrongPass123!')
    expect(hash).not.toBe('StrongPass123!')
    expect(hash.startsWith('$2')).toBe(true)
    expect(await verifyPassword({ password: 'StrongPass123!', hash })).toBe(true)
    expect(await verifyPassword({ password: 'incorrect', hash })).toBe(false)
  })
})

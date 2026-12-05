import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mobile Bearer JWTs are revalidated against the current user and clinic on each request.
const mockHeaders = vi.hoisted(() => ({ value: new Headers() }))
const mockCookies = vi.hoisted(() => ({ get: vi.fn() }))
const mockFindUnique = vi.hoisted(() => vi.fn())
const mockJwtVerify = vi.hoisted(() => vi.fn())

process.env.SINGLE_ADMIN_EMAIL = 'd@clinic.test'

vi.mock('next/headers', () => ({
  headers: async () => mockHeaders.value,
  cookies: async () => ({ get: mockCookies.get }),
}))
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique: mockFindUnique } } }))
vi.mock('jose', () => ({ jwtVerify: mockJwtVerify }))

const { getAuthenticatedHospital } = await import('@/lib/api-helpers')

function bearer(sub = 'user-1') {
  mockHeaders.value = new Headers({ authorization: 'Bearer a.valid.jwt' })
  mockJwtVerify.mockResolvedValue({
    payload: { sub, role: 'DOCTOR', hospitalId: 'h1', email: 'd@clinic.test', authVersion: 0 },
  })
}

function activeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'd@clinic.test',
    name: 'Dr Test',
    role: 'DOCTOR',
    hospitalId: 'h1',
    isHospitalAdmin: false,
    isActive: true,
    mustChangePassword: false,
    authVersion: 0,
    staff: { id: 'staff-1', isActive: true },
    hospital: { isActive: true, slug: 'test-clinic' },
    ...overrides,
  }
}

describe('getAuthenticatedHospital with a mobile Bearer token', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockHeaders.value = new Headers()
    mockCookies.get.mockReturnValue(undefined)
  })

  it('accepts a valid token for an active user in an active clinic', async () => {
    bearer()
    mockFindUnique.mockResolvedValue(activeUser())

    const result = await getAuthenticatedHospital()

    expect(result.error).toBeNull()
    expect(result.hospitalId).toBe('h1')
    expect(mockFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'user-1' } })
    )
  })

  it('rejects a still-valid token once the user is deactivated', async () => {
    bearer()
    mockFindUnique.mockResolvedValue(activeUser({ isActive: false }))

    const result = await getAuthenticatedHospital()

    expect(result.user).toBeNull()
    expect(result.error?.status).toBe(401)
  })

  it('rejects a still-valid token once the clinic is deactivated', async () => {
    bearer()
    mockFindUnique.mockResolvedValue(
      activeUser({ hospital: { isActive: false, slug: 'test-clinic' } })
    )

    expect((await getAuthenticatedHospital()).error?.status).toBe(401)
  })

  it('rejects a token for a user that no longer exists', async () => {
    bearer('gone')
    mockFindUnique.mockResolvedValue(null)

    expect((await getAuthenticatedHospital()).error?.status).toBe(401)
  })

  it('rejects a token whose signature does not verify, without a lookup', async () => {
    mockHeaders.value = new Headers({ authorization: 'Bearer forged' })
    mockJwtVerify.mockRejectedValue(new Error('signature verification failed'))

    expect((await getAuthenticatedHospital()).error?.status).toBe(401)
    expect(mockFindUnique).not.toHaveBeenCalled()
  })
})

// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockRedirect = vi.fn()
const mockNext = vi.fn().mockReturnValue({ type: 'next' })
const mockGetStaffUserFromToken = vi.hoisted(() => vi.fn())

vi.mock('next/server', () => ({
  NextResponse: {
    redirect: (...args: any[]) => mockRedirect(...args),
    next: () => mockNext(),
    json: vi.fn(),
  },
}))

vi.mock('@/lib/auth', () => ({
  STAFF_AUTH_COOKIE: 'staff-auth-token',
  getStaffUserFromToken: mockGetStaffUserFromToken,
}))

import proxy, { config } from '@/proxy'

function makeRequest(pathname: string, { loggedIn = false, role = 'ADMIN' } = {}) {
  const url = new URL(`http://localhost:3000${pathname}`)
  mockGetStaffUserFromToken.mockResolvedValue(
    loggedIn
      ? {
          id: 'user-1',
          email: 'admin@example.test',
          name: 'Admin',
          role,
          hospitalId: 'hospital-1',
          isHospitalAdmin: true,
          mustChangePassword: false,
          isDemo: false,
        }
      : null
  )

  return {
    nextUrl: url,
    url: url.toString(),
    method: 'GET',
    cookies: {
      get: (name: string) =>
        name === 'staff-auth-token' && loggedIn ? { value: 'session-token' } : undefined,
    },
  }
}

describe('proxy', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRedirect.mockImplementation((url) => ({ type: 'redirect', url }))
    mockNext.mockReturnValue({ type: 'next' })
  })

  for (const route of [
    '/login',
    '/signup',
    '/forgot-password',
    '/verify-email',
    '/invite/accept',
    '/',
  ]) {
    it(`allows access to ${route} without auth`, async () => {
      await proxy(makeRequest(route))
      expect(mockNext).toHaveBeenCalled()
    })
  }

  it('allows all API routes through', async () => {
    await proxy(makeRequest('/api/patients'))
    expect(mockNext).toHaveBeenCalled()
    expect(mockRedirect).not.toHaveBeenCalled()
    expect(mockGetStaffUserFromToken).not.toHaveBeenCalled()
  })

  it('allows /api/auth routes through', async () => {
    await proxy(makeRequest('/api/auth/signin'))
    expect(mockNext).toHaveBeenCalled()
  })

  it('allows /api/public routes through', async () => {
    await proxy(makeRequest('/api/public/signup'))
    expect(mockNext).toHaveBeenCalled()
  })

  it('redirects logged-in user from /login to /dashboard', async () => {
    await proxy(makeRequest('/login', { loggedIn: true }))
    expect(mockRedirect).toHaveBeenCalled()
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('redirects logged-in user from /signup to /dashboard', async () => {
    await proxy(makeRequest('/signup', { loggedIn: true }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('redirects logged-in user from / to /dashboard', async () => {
    await proxy(makeRequest('/', { loggedIn: true }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('redirects unauthenticated user from /dashboard to /login', async () => {
    await proxy(makeRequest('/dashboard'))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/login')
  })

  it('includes callbackUrl when redirecting to login', async () => {
    await proxy(makeRequest('/patients'))
    expect(mockRedirect.mock.calls[0][0].searchParams.get('callbackUrl')).toBe('/patients')
  })

  it('allows ADMIN to access /settings', async () => {
    await proxy(makeRequest('/settings', { loggedIn: true, role: 'ADMIN' }))
    expect(mockNext).toHaveBeenCalled()
    expect(mockRedirect).not.toHaveBeenCalled()
  })

  it('redirects DOCTOR from /settings to /dashboard', async () => {
    await proxy(makeRequest('/settings', { loggedIn: true, role: 'DOCTOR' }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('allows DOCTOR to access /treatments', async () => {
    await proxy(makeRequest('/treatments', { loggedIn: true, role: 'DOCTOR' }))
    expect(mockNext).toHaveBeenCalled()
  })

  it('redirects RECEPTIONIST from /treatments to /dashboard', async () => {
    await proxy(makeRequest('/treatments', { loggedIn: true, role: 'RECEPTIONIST' }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('allows RECEPTIONIST to access /billing', async () => {
    await proxy(makeRequest('/billing', { loggedIn: true, role: 'RECEPTIONIST' }))
    expect(mockNext).toHaveBeenCalled()
  })

  it('allows LAB_TECH to access /lab', async () => {
    await proxy(makeRequest('/lab', { loggedIn: true, role: 'LAB_TECH' }))
    expect(mockNext).toHaveBeenCalled()
  })

  it('redirects RECEPTIONIST from /lab to /dashboard', async () => {
    await proxy(makeRequest('/lab', { loggedIn: true, role: 'RECEPTIONIST' }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('redirects DOCTOR from /staff to /dashboard', async () => {
    await proxy(makeRequest('/staff', { loggedIn: true, role: 'DOCTOR' }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('redirects DOCTOR from /inventory to /dashboard', async () => {
    await proxy(makeRequest('/inventory', { loggedIn: true, role: 'DOCTOR' }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })

  it('allows authenticated user to access /onboarding', async () => {
    await proxy(makeRequest('/onboarding', { loggedIn: true }))
    expect(mockNext).toHaveBeenCalled()
  })

  it('allows every authenticated role to access /dashboard', async () => {
    for (const role of ['ADMIN', 'DOCTOR', 'RECEPTIONIST', 'ACCOUNTANT', 'LAB_TECH']) {
      vi.clearAllMocks()
      mockNext.mockReturnValue({ type: 'next' })
      await proxy(makeRequest('/dashboard', { loggedIn: true, role }))
      expect(mockNext).toHaveBeenCalled()
    }
  })

  it('redirects RECEPTIONIST from /reports to /dashboard', async () => {
    await proxy(makeRequest('/reports', { loggedIn: true, role: 'RECEPTIONIST' }))
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/dashboard')
  })
})

describe('proxy stale JWT handling', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRedirect.mockImplementation((url) => ({ type: 'redirect', url }))
    mockNext.mockReturnValue({ type: 'next' })
  })

  it('redirects to login when the cookie token no longer resolves to a user', async () => {
    const req = makeRequest('/settings', { loggedIn: true })
    mockGetStaffUserFromToken.mockResolvedValue(null)
    await proxy(req)
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/login')
    expect(mockNext).not.toHaveBeenCalled()
  })

  it('redirects to login when token verification cannot resolve a user', async () => {
    const req = makeRequest('/staff', { loggedIn: true })
    mockGetStaffUserFromToken.mockResolvedValue(null)
    await proxy(req)
    expect(mockRedirect.mock.calls[0][0].pathname).toBe('/login')
    expect(mockNext).not.toHaveBeenCalled()
  })

  it('resolves the user from the staff JWT cookie', async () => {
    const req = makeRequest('/settings', { loggedIn: true, role: 'ADMIN' })
    await proxy(req)
    expect(mockGetStaffUserFromToken).toHaveBeenCalledWith('session-token')
    expect(mockNext).toHaveBeenCalled()
  })

  it('exports matcher config', () => {
    expect(config).toBeDefined()
    expect(config.matcher).toBeDefined()
    expect(Array.isArray(config.matcher)).toBe(true)
  })
})

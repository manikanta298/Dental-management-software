// @vitest-environment node
// The server-side halves of the former layouts and server pages. Each loader
// makes the decisions the server component made (redirect, 404, or the data to
// render); the React Router pages carry them out.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  session: vi.fn(),
  patient: vi.fn(),
  userFind: vi.fn(),
  hospitalFind: vi.fn(),
  patientFind: vi.fn(),
  linkFind: vi.fn(),
  policy: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ getServerSession: () => h.session() }))
vi.mock('@/lib/patient-auth', () => ({ getAuthenticatedPatient: () => h.patient() }))
vi.mock('@/lib/password-policy.server', () => ({ getPasswordPolicy: h.policy }))
vi.mock('@/lib/prisma', () => {
  const prisma = {
    user: { findUnique: h.userFind },
    hospital: { findUnique: h.hospitalFind },
    patient: { findUnique: h.patientFind },
    paymentLink: { findUnique: h.linkFind },
  }
  return { prisma, default: prisma }
})

const { GET: root } = await import('@/apps/api/src/routes/loaders/root/route')
const { GET: dashboard } = await import('@/apps/api/src/routes/loaders/dashboard-layout/route')
const { GET: onboarding } = await import('@/apps/api/src/routes/loaders/onboarding-layout/route')
const { GET: portal } = await import('@/apps/api/src/routes/loaders/portal-layout/route')
const { GET: settingsProfile } =
  await import('@/apps/api/src/routes/loaders/settings-profile/route')
const { GET: portalProfile } = await import('@/apps/api/src/routes/loaders/portal-profile/route')
const { GET: pay } = await import('@/apps/api/src/routes/loaders/pay/[token]/route')

const staff = {
  user: { id: 'u1', name: 'Asha', email: 'a@c.test', role: 'DOCTOR', hospitalId: 'h1' },
}
const json = async (r: Response) => r.json()

beforeEach(() => {
  vi.resetAllMocks()
  h.session.mockResolvedValue(null)
  h.patient.mockResolvedValue(null)
})

describe('root page', () => {
  it('sends a signed-in user to /dashboard and everyone else to /login', async () => {
    expect(await json(await root())).toEqual({ redirect: '/login' })
    h.session.mockResolvedValue(staff)
    expect(await json(await root())).toEqual({ redirect: '/dashboard' })
  })
})

describe('dashboard layout', () => {
  it('needs a session', async () => {
    expect(await json(await dashboard())).toEqual({ redirect: '/login' })
  })

  it('sends a clinic that has not finished setup to /onboarding', async () => {
    h.session.mockResolvedValue(staff)
    h.userFind.mockResolvedValue({ mustChangePassword: false })
    h.hospitalFind.mockResolvedValue({
      name: 'C',
      plan: 'FREE',
      logo: null,
      currency: 'INR',
      onboardingCompleted: false,
    })
    expect(await json(await dashboard())).toEqual({ redirect: '/onboarding' })
  })

  it('returns the shell data, with the same defaults', async () => {
    h.session.mockResolvedValue({ user: { id: 'u1', hospitalId: 'h1' } })
    h.userFind.mockResolvedValue({ mustChangePassword: false })
    h.hospitalFind.mockResolvedValue({
      name: 'C',
      plan: 'PRO',
      logo: 'l.png',
      currency: 'EUR',
      onboardingCompleted: true,
    })
    expect(await json(await dashboard())).toEqual({
      data: {
        currency: 'EUR',
        user: { name: 'User', email: '', role: 'RECEPTIONIST' },
        hospital: { name: 'C', plan: 'PRO', logo: 'l.png' },
      },
    })
  })

  it('falls back to INR and no hospital when the user has none', async () => {
    h.session.mockResolvedValue({ user: { id: 'u1' } })
    h.userFind.mockResolvedValue(null)
    expect(await json(await dashboard())).toMatchObject({
      data: { currency: 'INR', hospital: null },
    })
  })
})

describe('onboarding layout', () => {
  it('redirects to /login, /change-password and /dashboard as the layout did', async () => {
    expect(await json(await onboarding())).toEqual({ redirect: '/login' })
    h.session.mockResolvedValue(staff)
    h.userFind.mockResolvedValue({ mustChangePassword: true })
    expect(await json(await onboarding())).toEqual({ redirect: '/change-password' })
    h.userFind.mockResolvedValue({ mustChangePassword: false })
    h.hospitalFind.mockResolvedValue({ currency: 'INR', onboardingCompleted: true })
    expect(await json(await onboarding())).toEqual({ redirect: '/dashboard' })
  })

  it('lets an unfinished clinic through with its currency', async () => {
    h.session.mockResolvedValue(staff)
    h.userFind.mockResolvedValue({ mustChangePassword: false })
    h.hospitalFind.mockResolvedValue({ currency: 'USD', onboardingCompleted: false })
    expect(await json(await onboarding())).toEqual({ data: { currency: 'USD' } })
  })
})

describe('portal layout', () => {
  it('needs a patient session and a clinic', async () => {
    expect(await json(await portal())).toEqual({ redirect: '/portal/login' })
    h.patient.mockResolvedValue({
      hospitalId: 'h1',
      firstName: 'P',
      lastName: 'Q',
      patientId: 'PT1',
      phone: '9',
    })
    h.hospitalFind.mockResolvedValue(null)
    expect(await json(await portal())).toEqual({ redirect: '/portal/login' })
  })

  it('returns the shell data', async () => {
    h.patient.mockResolvedValue({
      hospitalId: 'h1',
      firstName: 'P',
      lastName: 'Q',
      patientId: 'PT1',
      phone: '9',
    })
    h.hospitalFind.mockResolvedValue({
      name: 'C',
      logo: null,
      phone: '1',
      email: 'e',
      slug: 'c',
      currency: 'INR',
    })
    expect(await json(await portal())).toEqual({
      data: {
        currency: 'INR',
        patient: { name: 'P Q', patientId: 'PT1', phone: '9' },
        hospital: { name: 'C', logo: null, slug: 'c' },
      },
    })
  })
})

describe('profile pages', () => {
  it('staff profile: /login without a session or user, else the card data', async () => {
    expect(await json(await settingsProfile())).toEqual({ redirect: '/login' })
    h.session.mockResolvedValue(staff)
    h.userFind.mockResolvedValue(null)
    expect(await json(await settingsProfile())).toEqual({ redirect: '/login' })
    h.userFind.mockResolvedValue({
      name: null,
      email: 'a@c.test',
      locale: 'de-DE',
      hospitalId: 'h1',
      hospital: { locale: 'en-IN', currency: 'EUR' },
    })
    h.policy.mockResolvedValue({ minLength: 12 })
    expect(await json(await settingsProfile())).toEqual({
      data: {
        name: '',
        email: 'a@c.test',
        locale: 'de-DE',
        hospitalLocale: 'en-IN',
        currency: 'EUR',
        policy: { minLength: 12 },
      },
    })
    expect(h.policy).toHaveBeenCalledWith('h1')
  })

  it('portal profile: /portal/login without a patient, else the card data', async () => {
    expect(await json(await portalProfile())).toEqual({ redirect: '/portal/login' })
    h.patient.mockResolvedValue({ id: 'p1' })
    h.patientFind.mockResolvedValue({ locale: null, hospital: null })
    expect(await json(await portalProfile())).toEqual({
      data: { locale: null, hospitalLocale: null, currency: 'INR' },
    })
  })
})

describe('public pay page', () => {
  const link = (over: Record<string, unknown> = {}) => ({
    expiresAt: new Date(Date.now() + 86_400_000),
    usedAt: null,
    amount: '500',
    invoice: {
      id: 'i1',
      invoiceNo: 'INV-1',
      totalAmount: '800',
      paidAmount: '500',
      balanceAmount: '300',
      status: 'PARTIAL',
      patient: { firstName: 'P', lastName: 'Q', phone: '9', email: null },
    },
    hospital: {
      name: 'C',
      logo: null,
      phone: '1',
      email: 'e',
      address: 'a',
      city: 'c',
      state: 's',
      locale: 'en-IN',
      currency: 'INR',
    },
    ...over,
  })
  const get = (token: string, query = '') =>
    pay(new NextRequest(`http://x.test/api/loaders/pay/${token}${query}`), {
      params: Promise.resolve({ token }),
    })

  it('is a 404 for an unknown token', async () => {
    h.linkFind.mockResolvedValue(null)
    expect(await json(await get('nope'))).toEqual({ notFound: true })
  })

  it('pays the lesser of the link amount and the current balance', async () => {
    h.linkFind.mockResolvedValue(link())
    const { data } = await json(await get('t1'))
    expect(data).toMatchObject({
      token: 't1',
      amount: 300,
      isExpired: false,
      isUsed: false,
      isPaid: false,
      locale: 'en-IN',
    })
    expect(data.invoice).toMatchObject({ totalAmount: 800, paidAmount: 500, balanceAmount: 300 })
    expect(data.patient).toEqual({ name: 'P Q', phone: '9' })
  })

  it('flags expired, used and paid links', async () => {
    h.linkFind.mockResolvedValue(link({ expiresAt: new Date(0), usedAt: new Date() }))
    expect((await json(await get('t'))).data).toMatchObject({ isExpired: true, isUsed: true })
    h.linkFind.mockResolvedValue(link({ invoice: { ...link().invoice, balanceAmount: '0' } }))
    expect((await json(await get('t'))).data).toMatchObject({ isPaid: true, amount: 0 })
  })

  it('applies ?lang= to this response only', async () => {
    h.linkFind.mockResolvedValue(link())
    expect((await json(await get('t', '?lang=de-DE'))).data.locale).toBe('de-DE')
  })
})

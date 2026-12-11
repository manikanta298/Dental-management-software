// Every main screen, rendered by the real router against the demo API.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { installDemo } from '@/apps/web/src/demo'

beforeAll(async () => {
  await installDemo()
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

async function open(path: string, as: 'u-admin' | 'u-doctor' | 'u-reception' | null = 'u-admin') {
  if (as) localStorage.setItem('demo.session', as)
  const { router: app } = await import('@/apps/web/src/routes.generated')
  const router = createMemoryRouter(app.routes, { initialEntries: [path] })
  return { ...render(<RouterProvider router={router} />), router }
}
const body = () => document.body.textContent ?? ''
const crashed = () =>
  /Unexpected Application Error|Something went wrong|could not be found/.test(body())
const seen = (text: string, timeout = 40_000) =>
  waitFor(() => expect(body()).toContain(text), { timeout })

describe('sign in', () => {
  it('shows the login page and signs in with a demo account', async () => {
    const { router } = await open('/login', null)
    await waitFor(
      () => expect(document.querySelector('input[type="email"], input[name="email"]')).toBeTruthy(),
      { timeout: 40_000 }
    )
    const email = document.querySelector(
      'input[type="email"], input[name="email"]'
    ) as HTMLInputElement
    const password = document.querySelector('input[type="password"]') as HTMLInputElement
    fireEvent.change(email, { target: { value: 'admin@demo.com' } })
    fireEvent.change(password, { target: { value: 'demo1234' } })
    fireEvent.click(document.querySelector('button[type="submit"]') as HTMLButtonElement)
    await waitFor(() => expect(router.state.location.pathname).toBe('/dashboard'), {
      timeout: 40_000,
    })
  })

  it('rejects a wrong password and stays on /login', async () => {
    const { router } = await open('/login', null)
    await waitFor(() => expect(document.querySelector('input[type="password"]')).toBeTruthy(), {
      timeout: 40_000,
    })
    fireEvent.change(
      document.querySelector('input[type="email"], input[name="email"]') as HTMLInputElement,
      { target: { value: 'admin@demo.com' } }
    )
    fireEvent.change(document.querySelector('input[type="password"]') as HTMLInputElement, {
      target: { value: 'nope' },
    })
    fireEvent.click(document.querySelector('button[type="submit"]') as HTMLButtonElement)
    await new Promise((r) => setTimeout(r, 800))
    expect(router.state.location.pathname).toBe('/login')
  })

  it('sends a visitor from /dashboard to /login', async () => {
    const { router } = await open('/dashboard', null)
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'), { timeout: 40_000 })
  })
})

describe('staff screens (signed in as the admin)', () => {
  const screens: Array<[string, string]> = [
    ['/dashboard', 'Aarav'],
    ['/patients', 'Aarav Sharma'],
    ['/patients/p-1', 'Aarav'],
    ['/appointments', 'APT-'],
    ['/treatments', 'Root Canal'],
    ['/billing', 'UPI'],
    ['/billing/invoices', 'INV-5001'],
    ['/inventory', 'Composite Resin A2'],
    ['/staff', 'Rahul'],
    ['/reports', 'eport'],
    ['/settings', 'etting'],
  ]
  it.each(screens)('%s renders its sample data', async (path, text) => {
    await open(path)
    await seen(text)
    expect(crashed()).toBe(false)
  })
})

describe('other screens render without crashing (sample data or empty state)', () => {
  const paths = [
    '/lab',
    '/communications',
    '/crm',
    '/devices',
    '/medications',
    '/prescriptions',
    '/sterilization',
    '/video',
    '/chat',
    '/settings/profile',
    '/settings/clinic',
    '/settings/billing',
  ]
  it.each(paths)('%s', async (path) => {
    const errors: string[] = []
    const onError = (e: ErrorEvent) => errors.push(e.message)
    window.addEventListener('error', onError)
    await open(path)
    await new Promise((r) => setTimeout(r, 2500))
    window.removeEventListener('error', onError)
    expect(body().length).toBeGreaterThan(50)
    expect(crashed(), body().slice(0, 300)).toBe(false)
    expect(errors).toEqual([])
  })
})

describe('patient portal', () => {
  it('shows the portal login', async () => {
    await open('/portal/login', null)
    await waitFor(() => expect(document.querySelector('input')).toBeTruthy(), { timeout: 40_000 })
  })
})

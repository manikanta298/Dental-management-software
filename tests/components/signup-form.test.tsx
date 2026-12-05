import { describe, it, expect, vi } from 'vitest'

const redirect = vi.hoisted(() => vi.fn())

vi.mock('next/navigation', () => ({ redirect }))

import SignupPage from '@/app/(auth)/signup/page'

describe('SignupPage', () => {
  it('redirects public registration to the login page', () => {
    SignupPage()
    expect(redirect).toHaveBeenCalledWith('/login')
  })
})

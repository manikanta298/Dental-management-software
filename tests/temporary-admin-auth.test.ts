import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isTemporaryAdminLoginEnabled,
  verifyTemporaryAdminPassword,
} from '../lib/temporary-admin-auth'

describe('temporary admin password authentication', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is disabled unless explicitly enabled and configured', () => {
    vi.stubEnv('TEMP_ADMIN_LOGIN_ENABLED', 'false')
    vi.stubEnv('TEMP_ADMIN_PASSWORD', 'temporary-password')
    expect(isTemporaryAdminLoginEnabled()).toBe(false)
    expect(verifyTemporaryAdminPassword('temporary-password')).toBe(false)
  })

  it('requires a non-empty configured password', () => {
    vi.stubEnv('TEMP_ADMIN_LOGIN_ENABLED', 'true')
    vi.stubEnv('TEMP_ADMIN_PASSWORD', '')
    expect(isTemporaryAdminLoginEnabled()).toBe(false)
    expect(verifyTemporaryAdminPassword('anything')).toBe(false)
  })

  it('accepts the exact configured password when enabled', () => {
    vi.stubEnv('TEMP_ADMIN_LOGIN_ENABLED', 'true')
    vi.stubEnv('TEMP_ADMIN_PASSWORD', 'MyTemporaryPassword')
    expect(isTemporaryAdminLoginEnabled()).toBe(true)
    expect(verifyTemporaryAdminPassword('MyTemporaryPassword')).toBe(true)
  })

  it('rejects incorrect passwords and different-length inputs', () => {
    vi.stubEnv('TEMP_ADMIN_LOGIN_ENABLED', 'true')
    vi.stubEnv('TEMP_ADMIN_PASSWORD', 'MyTemporaryPassword')
    expect(verifyTemporaryAdminPassword('wrong-password')).toBe(false)
    expect(verifyTemporaryAdminPassword('x')).toBe(false)
  })
})

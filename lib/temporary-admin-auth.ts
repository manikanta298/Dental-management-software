import { timingSafeEqual } from 'node:crypto'

/**
 * Temporary admin login is an environment-only override for the one existing
 * administrator selected by SINGLE_ADMIN_EMAIL. It never writes a password to
 * the database and is disabled unless both the flag and password are present.
 */
export function isTemporaryAdminLoginEnabled(): boolean {
  return (
    process.env.TEMP_ADMIN_LOGIN_ENABLED === 'true' &&
    typeof process.env.TEMP_ADMIN_PASSWORD === 'string' &&
    process.env.TEMP_ADMIN_PASSWORD.length > 0
  )
}

/** Compare the submitted value to the server-only env var without early byte comparison. */
export function verifyTemporaryAdminPassword(password: string): boolean {
  if (!isTemporaryAdminLoginEnabled()) return false

  const configured = Buffer.from(process.env.TEMP_ADMIN_PASSWORD!, 'utf8')
  const submitted = Buffer.from(password, 'utf8')

  // timingSafeEqual requires equal-sized buffers. Different lengths cannot match.
  return (
    configured.length > 0 &&
    configured.length === submitted.length &&
    timingSafeEqual(configured, submitted)
  )
}

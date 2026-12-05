/** Single-account allowlist shared by every authentication entry point. */
const configuredAdminEmail = (process.env.SINGLE_ADMIN_EMAIL || '').trim().toLowerCase()

export function isSingleAdminEmail(email: unknown): boolean {
  return (
    Boolean(configuredAdminEmail) &&
    typeof email === 'string' &&
    email.trim().toLowerCase() === configuredAdminEmail
  )
}

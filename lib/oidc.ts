import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose'
import { prisma } from './prisma'
import { appBaseUrl, AuthError } from './jwt-auth'

/**
 * Optional single sign-on (OpenID Connect, authorization-code flow with PKCE).
 * Configuration-gated: with OIDC_ISSUER unset nothing here is reachable.
 * It signs existing staff in (matched by a verified email); it never creates
 * users, because every user must belong to a clinic.
 */

export const OIDC_COOKIE = 'dental_oidc'
const OIDC_COOKIE_TTL_S = 10 * 60

export const oidcConfigured = () => !!process.env.OIDC_ISSUER

interface Discovery {
  authorization_endpoint: string
  token_endpoint: string
  jwks_uri: string
  issuer: string
}
let discovery: { value: Discovery; at: number } | null = null

async function getDiscovery(): Promise<Discovery> {
  if (discovery && Date.now() - discovery.at < 3_600_000) return discovery.value
  const issuer = process.env.OIDC_ISSUER!.replace(/\/$/, '')
  const res = await fetch(`${issuer}/.well-known/openid-configuration`)
  if (!res.ok) throw new AuthError(502, 'SSO provider is unreachable', 'OIDC_UNAVAILABLE')
  const value = (await res.json()) as Discovery
  discovery = { value, at: Date.now() }
  return value
}

const redirectUri = () => `${appBaseUrl()}/api/auth/oidc/callback`
const stateSecret = () => {
  const s = process.env.JWT_SECRET
  if (s && s.length >= 32) return new TextEncoder().encode(s)
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is not set')
  return new TextEncoder().encode('dev-only-access-secret-change-me-0123456789')
}
const b64url = (buf: Buffer) => buf.toString('base64url')

/** Begin sign-in: the provider URL to send the browser to, and the cookie that remembers this attempt. */
export async function beginOidc(
  callbackPath: string
): Promise<{ url: string; cookie: string; maxAge: number }> {
  const d = await getDiscovery()
  const state = b64url(randomBytes(16))
  const nonce = b64url(randomBytes(16))
  const verifier = b64url(randomBytes(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())

  const url = new URL(d.authorization_endpoint)
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.OIDC_CLIENT_ID || '',
    redirect_uri: redirectUri(),
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString()

  const cookie = await new SignJWT({ state, nonce, verifier, callbackPath })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${OIDC_COOKIE_TTL_S}s`)
    .sign(stateSecret())
  return { url: url.toString(), cookie, maxAge: OIDC_COOKIE_TTL_S }
}

/** Finish sign-in: validate the callback and return the matching active staff user id. */
export async function completeOidc(args: {
  code: string
  state: string
  cookie: string
}): Promise<{ userId: string; callbackPath: string }> {
  let saved: { state: string; nonce: string; verifier: string; callbackPath: string }
  try {
    const { payload } = await jwtVerify(args.cookie, stateSecret(), { algorithms: ['HS256'] })
    saved = payload as unknown as typeof saved
  } catch {
    throw new AuthError(400, 'Sign-in attempt expired', 'OIDC_STATE')
  }
  if (saved.state !== args.state) throw new AuthError(400, 'Invalid sign-in state', 'OIDC_STATE')

  const d = await getDiscovery()
  const tokenRes = await fetch(d.token_endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: args.code,
      redirect_uri: redirectUri(),
      client_id: process.env.OIDC_CLIENT_ID || '',
      client_secret: process.env.OIDC_CLIENT_SECRET || '',
      code_verifier: saved.verifier,
    }),
  })
  if (!tokenRes.ok) throw new AuthError(401, 'SSO sign-in failed', 'OIDC_EXCHANGE')
  const { id_token } = (await tokenRes.json()) as { id_token?: string }
  if (!id_token) throw new AuthError(401, 'SSO sign-in failed', 'OIDC_EXCHANGE')

  const { payload } = await jwtVerify(id_token, createRemoteJWKSet(new URL(d.jwks_uri)), {
    issuer: d.issuer,
    audience: process.env.OIDC_CLIENT_ID || '',
  }).catch(() => {
    throw new AuthError(401, 'SSO sign-in failed', 'OIDC_TOKEN')
  })
  if (payload.nonce !== saved.nonce) throw new AuthError(401, 'SSO sign-in failed', 'OIDC_NONCE')

  const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : null
  if (!email || payload.email_verified === false) {
    throw new AuthError(401, 'Your SSO account has no verified email', 'OIDC_EMAIL')
  }
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true },
  })
  if (!user) throw new AuthError(401, 'No account for this email', 'OIDC_NO_ACCOUNT')
  return { userId: user.id, callbackPath: saved.callbackPath }
}

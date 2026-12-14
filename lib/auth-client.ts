'use client'

import { useEffect, useSyncExternalStore } from 'react'

// Browser side of staff authentication (JWT in HttpOnly cookies, see
// lib/jwt-auth). The cookies are set and renewed by the server, so this only
// calls the /api/auth endpoints and keeps the current session in memory.

interface SessionUser {
  id: string
  name: string
  email: string
  role: string
  hospitalId: string
  isHospitalAdmin: boolean
  staffId?: string
  image: string | null
  emailVerified: boolean
}
export interface ClientSession {
  user: SessionUser
  session: { id: string; expiresAt: string }
}

export interface AuthFailure {
  message: string
  code?: string
  status: number
  statusText: string
}
type Result<T> = { data: T; error: null } | { data: null; error: AuthFailure }

async function call<T>(path: string, init: RequestInit = {}): Promise<Result<T>> {
  const res = await fetch(`/api/auth/${path}`, {
    credentials: 'same-origin',
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
  })
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    // an empty body
  }
  if (!res.ok) {
    const failure = (body ?? {}) as { message?: string; code?: string }
    return {
      data: null,
      error: {
        message: failure.message ?? res.statusText,
        code: failure.code,
        status: res.status,
        statusText: res.statusText,
      },
    }
  }
  return { data: body as T, error: null }
}

const post = <T>(path: string, body?: unknown) =>
  call<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

// ── Session store ────────────────────────────────────────────────────────────

type State = { status: 'unknown' } | { status: 'ready'; session: ClientSession | null }
let state: State = { status: 'unknown' }
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(next: State) {
  state = next
  listeners.forEach((l) => l())
}

/** Re-read the session from the server (renewing the cookies if they expired). */
export function refreshSession(): Promise<void> {
  loading ??= call<ClientSession | null>('session')
    .then((r) => set({ status: 'ready', session: r.error ? null : r.data }))
    .finally(() => {
      loading = null
    })
  return loading
}

export function useSession(): { data: ClientSession | null; isPending: boolean } {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => state,
    () => state
  )
  useEffect(() => {
    if (state.status === 'unknown') void refreshSession()
  }, [])
  return current.status === 'ready'
    ? { data: current.session, isPending: false }
    : { data: null, isPending: true }
}

// ── Actions ──────────────────────────────────────────────────────────────────

export const signIn = {
  async email(input: { email: string; password: string }) {
    const result = await post<{ user: SessionUser }>('sign-in/email', input)
    if (!result.error) await refreshSession()
    return result
  },
}

export async function signOut(options?: { fetchOptions?: { onSuccess?: () => void } }) {
  const result = await post<{ success: boolean }>('sign-out')
  set({ status: 'ready', session: null })
  if (!result.error) options?.fetchOptions?.onSuccess?.()
  return result
}

export const authClient = {
  signIn,
  signOut,
  useSession,
  requestPasswordReset: (input: { email: string; redirectTo?: string }) =>
    post<{ status: boolean }>('request-password-reset', input),
  resetPassword: (input: { newPassword: string; token: string }) =>
    post<{ status: boolean }>('reset-password', input),
  async changePassword(input: {
    currentPassword: string
    newPassword: string
    revokeOtherSessions?: boolean
  }) {
    const result = await post<{ status: boolean }>('change-password', input)
    if (!result.error) await refreshSession()
    return result
  },
}

// Whether the SSO button should render. Server-side OIDC is gated on
// OIDC_ISSUER; the client mirrors that with a public flag.
export const oidcEnabled = process.env.NEXT_PUBLIC_OIDC_ENABLED === 'true'

/** Start the OIDC/SSO flow: the server returns the provider's URL and we go there. */
export async function signInWithOidc(callbackURL: string): Promise<void> {
  const { data } = await post<{ url?: string }>('oidc/start', { callbackURL })
  if (data?.url) window.location.href = data.url
}

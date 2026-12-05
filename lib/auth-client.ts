'use client'

import { useEffect, useState } from 'react'

type AuthFailure = { status: number; code?: string; message?: string }
type AuthResult = { error: AuthFailure | null; data?: unknown }

async function post(path: string, body: Record<string, unknown> = {}): Promise<AuthResult> {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  return {
    error: response.ok
      ? null
      : {
          status: response.status,
          code: data.code,
          message: data.error || data.message,
        },
    data,
  }
}

export const signIn = {
  email: ({ email, password }: { email: string; password: string }) =>
    post('/api/auth/login', { email, password }),
}

export async function signOut(options?: {
  fetchOptions?: { onSuccess?: () => void }
}): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
  options?.fetchOptions?.onSuccess?.()
}

export const authClient = {
  changePassword: (body: {
    currentPassword: string
    newPassword: string
    revokeOtherSessions?: boolean
  }) => post('/api/auth/change-password', body),
  requestPasswordReset: (body: { email: string; redirectTo?: string }) =>
    post('/api/auth/request-password-reset', body),
  resetPassword: (body: { newPassword: string; token: string }) =>
    post('/api/auth/reset-password', body),
}

/** Read the current staff user from the HttpOnly JWT session endpoint. */
export function useSession() {
  const [data, setData] = useState<{ user: Record<string, unknown> } | null>(null)
  const [isPending, setIsPending] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null
        const result = await response.json()
        return result?.user ? { user: result.user as Record<string, unknown> } : null
      })
      .then((session) => {
        if (!cancelled) setData(session)
      })
      .catch(() => {
        if (!cancelled) setData(null)
      })
      .finally(() => {
        if (!cancelled) setIsPending(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { data, isPending }
}

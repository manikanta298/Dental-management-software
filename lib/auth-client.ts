'use client'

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
    error: response.ok ? null : {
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

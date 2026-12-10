import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Per-request state that Next.js keeps in its own async store and the app's
 * library code reads through `headers()` / `cookies()` from 'next/headers'
 * (lib/api-helpers, lib/patient-auth, lib/auth, lib/i18n/request).
 *
 * The route adapter opens one of these around every handler call, and the
 * 'next/headers' shim reads it, so that code keeps working unchanged.
 */
export interface RequestContext {
  headers: Headers
  /** Cookies a handler or plugin set through cookies().set(...), to be sent back. */
  setCookies: string[]
}

export const requestContext = new AsyncLocalStorage<RequestContext>()

export function currentRequest(): RequestContext {
  const ctx = requestContext.getStore()
  if (!ctx) {
    // Next.js throws the same way outside a request scope.
    throw new Error('`headers()` / `cookies()` was called outside a request scope.')
  }
  return ctx
}

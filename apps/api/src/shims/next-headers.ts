import { currentRequest } from '../request-context'

/** Stand-in for `next/headers` (aliased in at build time). Same shapes the app uses. */
export async function headers(): Promise<Headers> {
  return currentRequest().headers
}

function parseCookies(header: string | null): Map<string, string> {
  const jar = new Map<string, string>()
  for (const part of (header ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i < 1) continue
    const name = part.slice(0, i).trim()
    let value = part.slice(i + 1).trim()
    try {
      value = decodeURIComponent(value)
    } catch {
      // keep the raw value
    }
    if (!jar.has(name)) jar.set(name, value)
  }
  return jar
}

export interface CookieOptions {
  path?: string
  domain?: string
  maxAge?: number
  expires?: Date | number
  httpOnly?: boolean
  secure?: boolean
  sameSite?: boolean | 'lax' | 'strict' | 'none'
}

export function serializeCookie(name: string, value: string, o: CookieOptions = {}): string {
  let out = `${name}=${encodeURIComponent(value)}`
  out += `; Path=${o.path ?? '/'}`
  if (o.domain) out += `; Domain=${o.domain}`
  if (o.maxAge !== undefined) out += `; Max-Age=${Math.floor(o.maxAge)}`
  if (o.expires !== undefined) out += `; Expires=${new Date(o.expires).toUTCString()}`
  if (o.httpOnly) out += '; HttpOnly'
  if (o.secure) out += '; Secure'
  if (o.sameSite) {
    const s = o.sameSite === true ? 'strict' : o.sameSite
    out += `; SameSite=${s.charAt(0).toUpperCase()}${s.slice(1)}`
  }
  return out
}

export async function cookies() {
  const ctx = currentRequest()
  const jar = parseCookies(ctx.headers.get('cookie'))
  return {
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    has: (name: string) => jar.has(name),
    set(
      nameOrOptions: string | ({ name: string; value: string } & CookieOptions),
      value?: string,
      options?: CookieOptions
    ) {
      const c =
        typeof nameOrOptions === 'string'
          ? { name: nameOrOptions, value: value ?? '', ...options }
          : nameOrOptions
      const { name, value: v, ...opts } = c
      jar.set(name, v)
      ctx.setCookies.push(serializeCookie(name, v, opts))
    },
    delete(name: string) {
      jar.delete(name)
      ctx.setCookies.push(serializeCookie(name, '', { maxAge: 0, expires: new Date(0) }))
    },
  }
}

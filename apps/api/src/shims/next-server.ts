import { serializeCookie, type CookieOptions } from './next-headers'

/** Request cookie jar (`req.cookies.get(name)?.value`). */
class RequestCookies {
  private jar = new Map<string, string>()
  constructor(header: string | null) {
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
      if (!this.jar.has(name)) this.jar.set(name, value)
    }
  }
  get(name: string) {
    return this.jar.has(name) ? { name, value: this.jar.get(name)! } : undefined
  }
  getAll() {
    return [...this.jar].map(([name, value]) => ({ name, value }))
  }
  has(name: string) {
    return this.jar.has(name)
  }
}

export class NextURL extends URL {}

/** Stand-in for next/server's NextRequest: a Request plus nextUrl and cookies. */
export class NextRequest extends Request {
  readonly nextUrl: NextURL
  readonly cookies: RequestCookies
  constructor(input: string | URL | Request, init?: RequestInit & { duplex?: 'half' }) {
    super(input as RequestInfo, init)
    this.nextUrl = new NextURL(
      typeof input === 'string' || input instanceof URL ? input : input.url
    )
    this.cookies = new RequestCookies(this.headers.get('cookie'))
  }
}

/** Response cookie jar (`response.cookies.set(name, value, options)`). */
class ResponseCookies {
  constructor(private headers: Headers) {}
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
    this.headers.append('set-cookie', serializeCookie(name, v, opts))
    return this
  }
  delete(name: string) {
    return this.set(name, '', { maxAge: 0, expires: new Date(0) })
  }
}

/** Stand-in for next/server's NextResponse (json, redirect, next, cookies). */
export class NextResponse<T = unknown> extends Response {
  readonly cookies: ResponseCookies
  declare readonly _body?: T
  constructor(body?: BodyInit | null, init?: ResponseInit) {
    super(body, init)
    this.cookies = new ResponseCookies(this.headers)
  }
  static json<D>(data: D, init?: ResponseInit): NextResponse<D> {
    const headers = new Headers(init?.headers)
    if (!headers.has('content-type')) headers.set('content-type', 'application/json')
    return new NextResponse<D>(JSON.stringify(data), { ...init, headers })
  }
  static redirect(url: string | URL, init?: number | ResponseInit): NextResponse {
    const status = typeof init === 'number' ? init : (init?.status ?? 307)
    if (![301, 302, 303, 307, 308].includes(status)) {
      throw new RangeError('Failed to execute "redirect" on "response": Invalid status code')
    }
    const headers = new Headers(typeof init === 'object' ? init.headers : undefined)
    headers.set('location', String(url))
    return new NextResponse(null, { status, headers })
  }
  static next(init?: ResponseInit): NextResponse {
    return new NextResponse(null, init)
  }
}

export type { NextRequest as NextRequestType }

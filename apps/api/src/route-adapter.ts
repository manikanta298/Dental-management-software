import { Readable } from 'node:stream'
import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from 'express'
import { NextRequest } from './shims/next-server'
import { requestContext, type RequestContext } from './request-context'

/**
 * Runs a Next.js route-handler module (`export async function GET(req, ctx)`)
 * under Express, with the handler's code untouched.
 *
 *   Express req -> Web Request (NextRequest) -> handler -> Web Response -> Express res
 */
export type RouteHandler = (
  req: NextRequest,
  ctx: { params: Promise<Record<string, string | string[]>> }
) => Response | Promise<Response>
export type RouteModule = Partial<
  Record<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'OPTIONS' | 'HEAD', RouteHandler>
>

const BODYLESS = new Set(['GET', 'HEAD'])

/** Public origin of the request: same Host header the client used, https when a proxy said so. */
export function requestOrigin(req: ExpressRequest): string {
  const forwarded = req.headers['x-forwarded-proto']
  const proto =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim() ||
    (req.socket && 'encrypted' in req.socket && req.socket.encrypted ? 'https' : 'http')
  return `${proto}://${req.headers.host ?? 'localhost'}`
}

export function toWebRequest(req: ExpressRequest): NextRequest {
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue
    if (Array.isArray(value)) for (const v of value) headers.append(key, v)
    else headers.set(key, value)
  }
  const init: RequestInit & { duplex?: 'half' } = { method: req.method, headers }
  if (!BODYLESS.has(req.method)) {
    init.body = Readable.toWeb(req) as unknown as ReadableStream
    init.duplex = 'half'
  }
  return new NextRequest(new URL(req.originalUrl, requestOrigin(req)), init)
}

export async function sendWebResponse(
  res: ExpressResponse,
  response: Response,
  extraCookies: string[],
  omitBody: boolean
): Promise<void> {
  res.status(response.status)
  const seen = new Set<string>()
  response.headers.forEach((value, key) => {
    if (key === 'set-cookie') return
    seen.add(key)
    res.setHeader(key, value)
  })
  // Cookies set through cookies().set(...) (e.g. by Better Auth's nextCookies
  // plugin) go out too, unless the response already sets one of that name.
  const fromResponse = response.headers.getSetCookie()
  const names = new Set(fromResponse.map((c) => c.split('=')[0]))
  const cookies = [...fromResponse, ...extraCookies.filter((c) => !names.has(c.split('=')[0]))]
  if (cookies.length) res.setHeader('set-cookie', cookies)

  if (!response.body || omitBody) {
    if (response.body) await response.body.cancel()
    res.end()
    return
  }
  const stream = Readable.fromWeb(response.body as never)
  res.on('close', () => stream.destroy())
  await new Promise<void>((resolve, reject) => {
    stream.on('error', reject)
    stream.on('end', resolve)
    stream.pipe(res)
  })
}

export interface MountedRoute {
  /** Express path, e.g. /api/patients/:id */
  path: string
  /** Names of the dynamic segments, in order; catch-all names map to string[] */
  catchAll?: string
  module: RouteModule
}

export function adaptRoute(route: MountedRoute) {
  const allow = [
    ...new Set([
      ...(Object.keys(route.module) as (keyof RouteModule)[]).filter(
        (m) => typeof route.module[m] === 'function'
      ),
      ...(route.module.GET ? ['HEAD'] : []),
      'OPTIONS',
    ]),
  ].sort()

  return async (req: ExpressRequest, res: ExpressResponse, next: NextFunction) => {
    try {
      const method = req.method.toUpperCase() as keyof RouteModule
      // Same rules as Next.js: HEAD falls back to GET (without a body), OPTIONS
      // is answered automatically unless the route defines its own.
      const handler = route.module[method] ?? (method === 'HEAD' ? route.module.GET : undefined)
      if (!handler) {
        if (method === 'OPTIONS') {
          res.status(204).setHeader('Allow', allow.join(', ')).end()
          return
        }
        res.status(405).setHeader('Allow', allow.join(', ')).end()
        return
      }

      const params: Record<string, string | string[]> = {}
      for (const [key, value] of Object.entries(req.params ?? {})) {
        params[key] =
          key === route.catchAll && !Array.isArray(value)
            ? [String(value)]
            : (value as string | string[])
      }

      const context: RequestContext = { headers: new Headers(), setCookies: [] }
      const webRequest = toWebRequest(req)
      context.headers = webRequest.headers

      const response = await requestContext.run(context, () =>
        Promise.resolve(handler(webRequest, { params: Promise.resolve(params) }))
      )
      await sendWebResponse(res, response, context.setCookies, req.method === 'HEAD')
    } catch (err) {
      next(err)
    }
  }
}

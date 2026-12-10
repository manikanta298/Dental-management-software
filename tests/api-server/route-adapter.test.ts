// @vitest-environment node
// Runs in node: tests/setup.ts only touches `window` when there is one.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import { request as httpRequest, type Server } from 'node:http'
import { createApp, sortRoutes } from '../../apps/api/src/app'
import type { MountedRoute, RouteModule } from '../../apps/api/src/route-adapter'
import { NextRequest, NextResponse } from '../../apps/api/src/shims/next-server'
import { cookies, headers } from '../../apps/api/src/shims/next-headers'

// tests/setup.ts replaces global fetch with a mock, so talk to the server with
// node:http and hand back a real Response.
async function fetch(
  url: string,
  init: {
    method?: string
    headers?: Record<string, string>
    body?: string | FormData
    redirect?: string
  } = {}
): Promise<Response> {
  let body: Buffer | undefined
  const headers: Record<string, string> = { ...(init.headers ?? {}) }
  if (init.body instanceof FormData) {
    const r = new Response(init.body)
    headers['content-type'] = r.headers.get('content-type')!
    body = Buffer.from(await r.arrayBuffer())
  } else if (typeof init.body === 'string') {
    body = Buffer.from(init.body)
  }
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, { method: init.method ?? 'GET', headers }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => {
        const h = new Headers()
        for (const [k, v] of Object.entries(res.headers)) {
          for (const item of Array.isArray(v) ? v : [v ?? '']) h.append(k, item)
        }
        const hasBody = chunks.length > 0 && ![204, 304].includes(res.statusCode!)
        resolve(
          new Response(hasBody ? Buffer.concat(chunks) : null, {
            status: res.statusCode,
            headers: h,
          })
        )
      })
    })
    req.on('error', reject)
    req.end(body)
  })
}

const patients: RouteModule = {
  GET: async (req, { params }) => {
    const { id } = await params
    return NextResponse.json({
      id,
      q: req.nextUrl.searchParams.get('q'),
      session: req.cookies.get('sid')?.value,
    })
  },
  POST: async (req) => NextResponse.json({ received: await req.json() }, { status: 201 }),
  DELETE: async () => new NextResponse(null, { status: 204 }),
}
const mod = (m: RouteModule, path: string, catchAll?: string): MountedRoute => ({
  path,
  module: m,
  catchAll,
})

const routes: MountedRoute[] = [
  mod(patients, '/api/patients/:id'),
  mod({ GET: async () => NextResponse.json({ which: 'static' }) }, '/api/patients/new'),
  mod(
    {
      GET: async (_req, { params }) => NextResponse.json({ path: (await params).path }),
    },
    '/api/uploads/*path',
    'path'
  ),
  mod(
    {
      // library code reads the request through next/headers, not from `req`
      GET: async () => {
        const auth = (await headers()).get('authorization')
        const jar = await cookies()
        jar.set('fresh', 'v1', { httpOnly: true })
        return NextResponse.json({ auth, sid: jar.get('sid')?.value })
      },
    },
    '/api/ctx'
  ),
  mod(
    {
      GET: async () => {
        const r = NextResponse.json({ ok: true })
        r.cookies.set('a', '1', { httpOnly: true, path: '/' })
        r.cookies.set('b', '2')
        return r
      },
    },
    '/api/cookies'
  ),
  mod({ GET: async () => NextResponse.redirect('http://x.test/next', 302) }, '/api/redirect'),
  mod(
    {
      POST: async (req) => {
        const fd = await req.formData()
        return NextResponse.json({ name: (fd.get('file') as File).name, note: fd.get('note') })
      },
    },
    '/api/upload'
  ),
  mod(
    {
      GET: async () => {
        throw new Error('boom')
      },
    },
    '/api/crash'
  ),
  mod(
    { OPTIONS: async () => new NextResponse(null, { status: 204, headers: { 'x-own': '1' } }) },
    '/api/own-options'
  ),
]

let server: Server
let base: string
beforeAll(async () => {
  server = createApp(routes).listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise((r) => server.close(() => r(undefined))))

describe('route adapter', () => {
  it('passes dynamic params, query string and request cookies', async () => {
    const res = await fetch(`${base}/api/patients/p1?q=smith`, {
      headers: { cookie: 'sid=abc%20d' },
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: 'p1', q: 'smith', session: 'abc d' })
  })

  it('prefers static routes over dynamic ones, as Next.js does', async () => {
    expect(await (await fetch(`${base}/api/patients/new`)).json()).toEqual({ which: 'static' })
  })

  it('exposes catch-all params as an array', async () => {
    expect(await (await fetch(`${base}/api/uploads/a/b/c.png`)).json()).toEqual({
      path: ['a', 'b', 'c.png'],
    })
  })

  it('streams JSON request bodies and keeps response status', async () => {
    const res = await fetch(`${base}/api/patients/p1`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ a: 1 }),
    })
    expect(res.status).toBe(201)
    expect(await res.json()).toEqual({ received: { a: 1 } })
  })

  it('supports multipart/form-data uploads', async () => {
    const fd = new FormData()
    fd.set('file', new File(['hello'], 'x-ray.txt'))
    fd.set('note', 'hi')
    const res = await fetch(`${base}/api/upload`, { method: 'POST', body: fd })
    expect(await res.json()).toEqual({ name: 'x-ray.txt', note: 'hi' })
  })

  it('lets library code read headers() and cookies() for the current request', async () => {
    const res = await fetch(`${base}/api/ctx`, {
      headers: { authorization: 'Bearer t', cookie: 'sid=s1' },
    })
    expect(await res.json()).toEqual({ auth: 'Bearer t', sid: 's1' })
    expect(res.headers.getSetCookie()).toEqual(['fresh=v1; Path=/; HttpOnly'])
  })

  it('does not leak request context between concurrent requests', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        fetch(`${base}/api/ctx`, { headers: { authorization: `Bearer ${i}` } }).then((r) =>
          r.json()
        )
      )
    )
    expect(results.map((r) => r.auth)).toEqual(Array.from({ length: 20 }, (_, i) => `Bearer ${i}`))
  })

  it('sends several Set-Cookie headers separately', async () => {
    const res = await fetch(`${base}/api/cookies`)
    expect(res.headers.getSetCookie()).toEqual(['a=1; Path=/; HttpOnly', 'b=2; Path=/'])
  })

  it('passes redirects through without following', async () => {
    const res = await fetch(`${base}/api/redirect`, { redirect: 'manual' })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('http://x.test/next')
  })

  it('answers HEAD from GET without a body, auto-OPTIONS, and 405 with Allow', async () => {
    const head = await fetch(`${base}/api/patients/p1`, { method: 'HEAD' })
    expect(head.status).toBe(200)
    expect(await head.text()).toBe('')
    const opts = await fetch(`${base}/api/patients/p1`, { method: 'OPTIONS' })
    expect(opts.status).toBe(204)
    expect(opts.headers.get('allow')).toBe('DELETE, GET, HEAD, OPTIONS, POST')
    const own = await fetch(`${base}/api/own-options`, { method: 'OPTIONS' })
    expect(own.headers.get('x-own')).toBe('1')
    const put = await fetch(`${base}/api/ctx`, { method: 'PUT' })
    expect(put.status).toBe(405)
    expect(put.headers.get('allow')).toBe('GET, HEAD, OPTIONS')
  })

  it('applies the CORS and security headers from next.config.js', async () => {
    const res = await fetch(`${base}/api/ctx`)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('access-control-allow-credentials')).toBe('true')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN')
    expect(res.headers.get('x-powered-by')).toBeNull()
  })

  it('answers unknown paths with 404 and uncaught errors with 500', async () => {
    expect((await fetch(`${base}/api/nope`)).status).toBe(404)
    const crash = await fetch(`${base}/api/crash`)
    expect(crash.status).toBe(500)
  })

  it('orders static before dynamic before catch-all', () => {
    const order = sortRoutes([
      { path: '/api/a/*rest', module: {} },
      { path: '/api/a/:id', module: {} },
      { path: '/api/a/new', module: {} },
    ]).map((r) => r.path)
    expect(order).toEqual(['/api/a/new', '/api/a/:id', '/api/a/*rest'])
  })

  it('NextRequest exposes nextUrl and cookies', () => {
    const r = new NextRequest('http://h.test/p?x=1', { headers: { cookie: 'a=1; b=2' } })
    expect(r.nextUrl.pathname).toBe('/p')
    expect(r.cookies.get('b')?.value).toBe('2')
  })
})

describe('route registry', () => {
  it('has a mounted route for every src/routes/**/route.ts (run `npm run api:routes` if this fails)', async () => {
    const { readdirSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const walk = (d: string): number =>
      readdirSync(d).reduce((n, f) => {
        const p = join(d, f)
        return n + (statSync(p).isDirectory() ? walk(p) : f === 'route.ts' ? 1 : 0)
      }, 0)
    const { readFileSync } = await import('node:fs')
    const generated = readFileSync('apps/api/src/routes.generated.ts', 'utf8')
    expect((generated.match(/^import \* as r\d+ /gm) ?? []).length).toBe(
      walk('apps/api/src/routes')
    )
  })
})

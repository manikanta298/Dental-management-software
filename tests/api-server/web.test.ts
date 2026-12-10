// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request as httpRequest, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createApp } from '../../apps/api/src/app'
import { NextResponse } from '../../apps/api/src/shims/next-server'

// tests/setup.ts replaces global fetch with a mock; use node:http.
function get(url: string, method = 'GET', headers: Record<string, string> = {}) {
  return new Promise<{
    status: number
    headers: Record<string, string | string[] | undefined>
    body: string
  }>((resolve, reject) => {
    const req = httpRequest(url, { method, headers }, (res) => {
      let body = ''
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

const dist = mkdtempSync(join(tmpdir(), 'web-'))
mkdirSync(join(dist, 'assets'))
writeFileSync(
  join(dist, 'index.html'),
  '<!doctype html><html lang="en" suppressHydrationWarning><head><!--boot--></head><body><div id="root"></div></body></html>'
)
writeFileSync(join(dist, 'assets', 'app-abc123.js'), 'console.log(1)')
writeFileSync(join(dist, 'manifest.json'), '{"name":"DentalERP"}')

const calls: string[] = []
const guard = async (req: Request) => {
  const { pathname } = new URL(req.url)
  calls.push(pathname)
  if (pathname.startsWith('/dashboard') && !req.headers.get('cookie')?.includes('session=')) {
    return NextResponse.redirect(new URL('/login?callbackUrl=%2Fdashboard', req.url))
  }
  return NextResponse.next()
}
const boot = async () => ({
  locale: 'de-DE',
  timeZone: 'Europe/Berlin',
  messages: { hi: '</script><b>' },
})

let server: Server
let base: string
beforeAll(async () => {
  const api = [
    { path: '/api/ping', module: { GET: async () => NextResponse.json({ pong: true }) } },
  ]
  server = createApp(api, { distDir: dist, guard: guard as never, boot }).listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => new Promise((r) => server.close(() => r(undefined))))

describe('web app serving', () => {
  it('answers a page URL with index.html carrying the request locale and messages', async () => {
    const res = await get(`${base}/login`)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toContain('text/html')
    expect(res.headers['cache-control']).toContain('no-store')
    expect(res.body).toContain('<html lang="de-DE"')
    expect(res.body).toContain('window.__BOOT__=')
    expect(res.body).toContain('"timeZone":"Europe/Berlin"')
  })

  it('escapes < in the injected messages so they cannot close the script tag', async () => {
    const { body } = await get(`${base}/login`)
    expect(body).not.toContain('</script><b>')
    expect(body).toContain('\\u003c/script>')
  })

  it('runs the page guard and sends its redirect (proxy.ts behaviour)', async () => {
    const res = await get(`${base}/dashboard/patients`)
    expect(res.status).toBe(307)
    expect(String(res.headers.location)).toContain('/login?callbackUrl=')
    const ok = await get(`${base}/dashboard`, 'GET', { cookie: 'session=1' })
    expect(ok.status).toBe(200)
  })

  it('serves hashed assets without the guard, cached for a year', async () => {
    calls.length = 0
    const res = await get(`${base}/assets/app-abc123.js`)
    expect(res.status).toBe(200)
    expect(String(res.headers['cache-control'])).toContain('immutable')
    expect(calls).not.toContain('/assets/app-abc123.js')
    expect((await get(`${base}/assets/missing.js`)).status).toBe(404)
  })

  it('still guards other static files, as proxy.ts did', async () => {
    calls.length = 0
    const res = await get(`${base}/manifest.json`)
    expect(res.status).toBe(200)
    expect(calls).toContain('/manifest.json')
  })

  it('leaves /api to the routes and keeps CORS headers to /api only', async () => {
    const api = await get(`${base}/api/ping`)
    expect(JSON.parse(api.body)).toEqual({ pong: true })
    expect(api.headers['access-control-allow-origin']).toBe('*')
    const page = await get(`${base}/login`)
    expect(page.headers['access-control-allow-origin']).toBeUndefined()
    expect(page.headers['x-frame-options']).toBe('SAMEORIGIN')
    expect((await get(`${base}/api/nope`)).status).toBe(404)
  })

  it('answers HEAD without a body', async () => {
    const res = await get(`${base}/login`, 'HEAD')
    expect(res.status).toBe(200)
    expect(res.body).toBe('')
  })
})

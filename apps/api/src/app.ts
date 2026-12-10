import compression from 'compression'
import express, { type ErrorRequestHandler, type Express } from 'express'
import { adaptRoute, type MountedRoute } from './route-adapter'
import { mountWeb, type WebOptions } from './spa'

/**
 * Headers next.config.js attached to every response (`headers()`), carried over
 * verbatim: CORS for the mobile app on /api/*, security headers everywhere.
 */
const API_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Cookie, X-CSRF-Token',
  'Access-Control-Allow-Credentials': 'true',
}
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
}

/** Next.js orders routes static > dynamic > catch-all; Express matches in registration order. */
export function sortRoutes(routes: MountedRoute[]): MountedRoute[] {
  const rank = (seg: string) => (seg.startsWith('*') ? 2 : seg.startsWith(':') ? 1 : 0)
  return [...routes].sort((a, b) => {
    const sa = a.path.split('/')
    const sb = b.path.split('/')
    for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
      if (sa[i] === undefined) return -1
      if (sb[i] === undefined) return 1
      const d = rank(sa[i]) - rank(sb[i])
      if (d !== 0) return d
    }
    return a.path.localeCompare(b.path)
  })
}

export function createApp(routes: MountedRoute[], web?: WebOptions): Express {
  const app = express()
  app.disable('x-powered-by') // poweredByHeader: false
  app.set('etag', false)
  // Redirects like Next's default: /path/ -> /path
  app.set('strict routing', false)

  app.use((req, res, next) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v)
    // next.config.js attached the CORS headers to /api/:path* only.
    if (req.path.startsWith('/api/'))
      for (const [k, v] of Object.entries(API_HEADERS)) res.setHeader(k, v)
    next()
  })

  // compress: true — but never buffer a live stream.
  app.use(
    compression({
      filter: (req, res) =>
        !String(res.getHeader('Content-Type') ?? '').includes('text/event-stream') &&
        compression.filter(req, res),
    })
  )

  // Bodies are streamed straight into the handler (req.json(), req.formData()),
  // exactly as in Next.js route handlers, so no body parser is installed here.
  for (const route of sortRoutes(routes)) app.all(route.path, adaptRoute(route))

  if (web) mountWeb(app, web)

  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not Found')
  })

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    // Handlers catch and shape their own errors; this is the last resort,
    // equivalent to Next.js's 500 for an uncaught throw.
    console.error('Unhandled route error:', err)
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.status(500).type('text/plain').send('Internal Server Error')
  }
  app.use(onError)
  return app
}

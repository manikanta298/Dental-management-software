import express, {
  type Express,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from 'express'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { requestContext, type RequestContext } from './request-context'
import { sendWebResponse, toWebRequest } from './route-adapter'
import type { NextRequest } from './shims/next-server'

export interface WebOptions {
  /** The built web app (apps/web/dist). */
  distDir: string
  /** The page guard (proxy.ts, moved unchanged to page-guard.ts). */
  guard: (req: NextRequest) => Promise<Response> | Response
  /** Locale and messages for the page (what the root layout resolved). */
  boot: () => Promise<{ locale: string; timeZone: string; messages: unknown }>
}

// proxy.ts's `config.matcher` excluded these from the guard; the static asset
// folder replaces `_next/static`.
const UNGUARDED = /^\/(assets\/|favicon\.ico|public(\/|$))/

const NO_STORE = 'private, no-cache, no-store, max-age=0, must-revalidate'

function escapeForScript(json: string) {
  return json
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

/**
 * Serves the web app: runs the page guard on navigations (redirects to /login,
 * role checks, as proxy.ts did), serves static files, and answers every other
 * page URL with index.html carrying the request's locale and messages.
 */
export function mountWeb(app: Express, { distDir, guard, boot }: WebOptions) {
  const indexHtml = readFileSync(join(distDir, 'index.html'), 'utf8')

  // Fingerprinted by Vite, so cacheable forever.
  app.use(
    '/assets',
    express.static(join(distDir, 'assets'), { immutable: true, maxAge: '1y', index: false })
  )
  const files = express.static(distDir, { index: false, redirect: false })

  app.use(async (req: ExpressRequest, res: ExpressResponse, next) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next()
      if (req.path.startsWith('/api/')) return next()
      if (req.path.startsWith('/assets/')) return next() // missing asset: 404 below

      // One context for the whole request, so cookies the guard renews (an
      // expired access token refreshed from the refresh cookie) go out with the page.
      const webRequest = toWebRequest(req)
      const context: RequestContext = { headers: webRequest.headers, setCookies: [] }

      if (!UNGUARDED.test(req.path)) {
        const decision = await requestContext.run(context, () => Promise.resolve(guard(webRequest)))
        if (decision.status >= 300) {
          await sendWebResponse(res, decision, context.setCookies, req.method === 'HEAD')
          return
        }
      }

      // Files that sit next to index.html (manifest.json, icon.svg, images).
      if (/\.[a-z0-9]+$/i.test(req.path)) {
        return files(req, res, () => res.status(404).type('text/plain').send('Not Found'))
      }

      const config = await requestContext.run(context, () => boot())
      const html = indexHtml
        .replace('<html lang="en"', `<html lang="${config.locale}"`)
        .replace(
          '<!--boot-->',
          `<script>window.__BOOT__=${escapeForScript(JSON.stringify(config))}</script>`
        )
      res.status(200).setHeader('Cache-Control', NO_STORE).type('html')
      if (context.setCookies.length) res.setHeader('set-cookie', context.setCookies)
      res.send(req.method === 'HEAD' ? undefined : html)
    } catch (err) {
      next(err)
    }
  })

  app.use((req, res, next) => {
    if (req.path.startsWith('/assets/'))
      return void res.status(404).type('text/plain').send('Not Found')
    next()
  })
}

export const hasWebBuild = (distDir: string) => existsSync(join(distDir, 'index.html'))

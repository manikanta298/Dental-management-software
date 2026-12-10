# DentalERP Express API (Phase 2)

The 203 route handlers, moved verbatim from `app/api/**` to `src/routes/**` (same folder names), served from Express.
No handler's code changed; only its location did.

    Express req -> Web Request (NextRequest shim) -> handler -> Web Response -> Express res

| Piece                         | What it does                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `scripts/generate-routes.mjs` | Scans `app/api`, writes `src/routes.generated.ts` (203 routes, Express paths). `npm run api:routes`                  |
| `src/route-adapter.ts`        | Calls a handler with `(req, { params })`; HEAD to GET, auto-OPTIONS, 405 + `Allow`, multiple `Set-Cookie`, streaming |
| `src/app.ts`                  | CORS + security headers from `next.config.js`, compression, static > dynamic > catch-all ordering, 404/500           |
| `src/server.ts`               | Listens, starts the outbox scheduler (was `instrumentation.ts`), graceful shutdown                                   |
| `src/shims/*`                 | `next/server`, `next/headers`, `next-intl/server` stand-ins, aliased in by `build.mjs` (also inside `better-auth`)   |
| `src/request-context.ts`      | AsyncLocalStorage so `headers()` / `cookies()` work in `lib/*`                                                       |

Run: `npm run api:dev` (port 4000). Build: `npm run api:build`. Image: `Dockerfile.api`.

Not in Phase 2: page routing and the role guard in `proxy.ts` (they gate pages, not `/api/*`); they move with the frontend in Phase 4.

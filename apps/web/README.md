# DentalERP web app (Phase 4)

React 19 + TypeScript + React Router, built with Vite. The 119 pages and the shared `components/`, `hooks/`
and `lib/` are the original Next.js code, moved (`app/` -> `apps/web/src/app/`) and otherwise untouched,
apart from the 3 layouts and 5 pages that were server components (see below).

| Piece                                  | What it does                                                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `scripts/generate-routes.mjs`          | Builds `src/routes.generated.tsx` from the folder tree (page/layout/(group)/[id]/[...rest]). `npm run web:routes`              |
| `vite.config.ts`                       | Aliases `next/link`, `next/navigation`, `next/dynamic`, `next-intl` to `src/shims/*`; inlines `NEXT_PUBLIC_*`; styled-jsx     |
| `src/shims/*`                          | Next.js API stand-ins on React Router / use-intl, so no page needed editing                                                    |
| `src/root.tsx`                         | Was `app/layout.tsx`: providers, locale/messages (from `window.__BOOT__`, re-read on `router.refresh()`), toaster              |
| `src/loader.tsx`                       | `<Loaded>`: client half of a server layout/page: waits for its loader, then redirects, shows 404, or renders with the data    |
| `../api/src/routes/loaders/*`          | Server half: the former layout/page server code, unchanged, answering `{redirect}` / `{notFound}` / `{data}`                  |
| `../api/src/page-guard.ts`             | `proxy.ts` moved unchanged; the API server runs it on every page navigation before serving `index.html`                       |

Run: `npm run build && npm start` (one process on :3000), or `npm run dev` (API on :4000 + `vite build --watch`).

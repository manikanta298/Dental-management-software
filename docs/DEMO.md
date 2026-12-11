# Demo mode (frontend only, no backend)

Runs the whole interface in the browser with sample data and dummy logins. No database, no API
server, no SMTP, no JWT secret, no video or file storage. Deploys as a static site, e.g. on Vercel.

## Deploy on Vercel

1. Push this repo to GitHub and import it in Vercel (**Add New → Project**).
2. Leave the settings as they are: `vercel.json` already sets
   - Install: `npm ci --ignore-scripts`
   - Build: `npm run build:demo`
   - Output: `apps/web/dist`
   - a rewrite of every path to `index.html` (single-page app)
3. Deploy. No environment variables are needed.

Locally: `npm ci --ignore-scripts && npm run build:demo`, then serve `apps/web/dist` with any static
server, e.g. `npx serve -s apps/web/dist`.

## Logins

| Role                             | Email              | Password   |
| -------------------------------- | ------------------ | ---------- |
| Admin                            | admin@demo.com     | demo1234   |
| Doctor                           | doctor@demo.com    | demo1234   |
| Receptionist                     | reception@demo.com | demo1234   |
| Patient portal (`/portal/login`) | phone 9876543210   | OTP 123456 |

A small "Demo logins" card appears on the login pages.

## What it is, and is not

- The browser's `fetch('/api/...')` is answered by `apps/web/src/demo/mock-api.ts` from
  `apps/web/src/demo/data.ts`. New patients and appointments live in memory until the page reloads;
  other saves just show success. Nothing is sent anywhere.
- Main screens have sample data: dashboard, patients (+ detail), appointments, treatments, treatment
  plans, billing, invoices, payments, insurance, inventory, staff, attendance, reports, CRM,
  video, patient portal. Screens without sample data show an empty state or a "no sample data yet" page.
  `tests/web-demo/crawl.test.tsx` lists them.
- The role-based access rules (`page-guard.ts`) are not applied in demo mode; every login sees every screen.
- The demo build does not need Prisma: `npm run demo:enums` writes the enum values the pages import.

## Moving to the real backend later

Build normally (`npm run build`, no `VITE_DEMO_MODE`): the demo code is not part of that bundle. Then set
`DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `ENCRYPTION_KEY`, `CRON_SECRET`, SMTP and storage as in
`.env.production.example`.

## Tests

`npx vitest run --config vitest.demo.config.ts` renders every page against the mock API.

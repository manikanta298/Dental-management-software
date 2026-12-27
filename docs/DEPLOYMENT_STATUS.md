# Deployment Status (as of this review)

Verified directly against the live repository (`manikanta298/Dental-management-software`, branch `main`).

## Database

**PostgreSQL**, confirmed in `prisma/schema.prisma` (`datasource db { provider = "postgresql" }`).
No MySQL remains anywhere in the codebase, Dockerfile, or compose files.

## What has been done

1. **Stack migration** — MySQL/Next.js → PostgreSQL/Express/React+Vite.
   - `lib/prisma.ts` uses the `pg` driver adapter.
   - All 219 former Next.js API routes moved to `apps/api/src/routes/`, running under Express.
   - All 119 pages moved to `apps/web/src/app/`, building as React + Vite + React Router; former
     server-rendered logic moved into small loader API endpoints.
   - One Docker image serves both API and frontend, on port 3000.

2. **Authentication — fully migrated to JWT.**
   - Staff web sign-in: 5-minute access JWT + 8-hour rotating refresh JWT, in HTTP-only cookies,
     backed by a new `AuthSession` table so sign-out and deactivation take effect immediately.
   - Better Auth fully removed — confirmed absent from `package.json` and the codebase.
   - Mobile app and patient portal unchanged (already JWT).

3. **Vercel demo mode — confirmed isolated.**
   - Only activates with `VITE_DEMO_MODE=true` (`npm run build:demo`).
   - The Dockerfile Coolify will use runs plain `npm run build`, which never sets that flag.
   - The real deployment will contain no dummy data, no mock login, no sample patients.

4. **Automatic migrations on deploy.**
   - `scripts/docker-entrypoint.sh`: with `RUN_MIGRATIONS=true`, runs `prisma migrate deploy` before
     the server starts, on every container start.

## Database migrations

Committed in `prisma/migrations/` and applied automatically on deploy with `RUN_MIGRATIONS=true`.

## Deploying on Coolify

Follow [`COOLIFY.md`](COOLIFY.md).

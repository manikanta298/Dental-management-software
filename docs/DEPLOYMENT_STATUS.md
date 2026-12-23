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

## What's left before deploying

**Blocking: the PostgreSQL baseline migration has not been generated yet.**
`prisma/migrations/` on `main` contains only `migration_lock.toml` — no table-creating migration exists.
A brand-new database currently has nowhere to store data.

**Action required:**
1. GitHub → repo → **Actions** tab → **Generate PostgreSQL Baseline Migration** → **Run workflow** →
   type `generate` → **Run workflow**.
2. It opens a pull request within about a minute. Confirm CI's `migrations` job passes on it.
3. Merge it.
4. Delete `.github/workflows/generate-baseline-migration.yml` afterward — it's a one-time tool.

Everything else (JWT secrets, Dockerfile, entrypoint) is ready and waiting on this one step.

## Deploying on Coolify (summary — full detail in `docs/COOLIFY.md`)

### 0. Prerequisites
- The baseline migration above, merged.
- A domain pointed at the VPS.
- Three secrets generated:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # NEXTAUTH_SECRET
  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # JWT_SECRET
  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # JWT_REFRESH_SECRET (different from JWT_SECRET)
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"      # ENCRYPTION_KEY
  node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"      # CRON_SECRET
  ```

### 1. Database
Coolify → Project → **+ New → Database → PostgreSQL**. Username `dental`, strong alphanumeric password,
database `dental_erp`, not publicly available. Copy the internal URL; change `postgres://` to
`postgresql://` for `DATABASE_URL`.

### 2. Application
**+ New → Application** from this repo, branch `main`, Build Pack **Dockerfile**, port **3000**, domain
`https://dental.example.com`.

### 3. Environment variables (required)

| Variable | Value |
|---|---|
| `DATABASE_URL` | from step 1 |
| `RUN_MIGRATIONS` | `true` |
| `NEXTAUTH_URL` | the exact public URL, no trailing slash |
| `NEXTAUTH_SECRET` | generated above |
| `JWT_SECRET` | generated above |
| `JWT_REFRESH_SECRET` | generated above, different from `JWT_SECRET` |
| `ENCRYPTION_KEY` | generated above |
| `CRON_SECRET` | generated above |
| `STORAGE_DRIVER` | `local` |

Do not set `NODE_ENV` or `PORT`. Optional variables (SMTP, S3, OIDC, calendars) are in `docs/COOLIFY.md`.

### 4. Storage
**Storages → + Add → Volume Mount**, destination `/app/uploads`.

### 5. Deploy and verify
Deploy, watch for `Applying database migrations...` then `DentalERP API listening on ... (219 routes,
web app)`. Then:
```bash
curl -s https://dental.example.com/api/health
curl -s https://dental.example.com/api/ready
```
Open `/signup` to create the first real clinic account.

Full guide, troubleshooting and rollback: `docs/COOLIFY.md`.

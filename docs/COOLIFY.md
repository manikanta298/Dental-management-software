# Deploying DentalERP on Coolify (Docker)

One Docker image serves the **frontend (React/Vite) and the backend (Express API)**. PostgreSQL is a
separate Coolify database resource. Two resources in total:

```
Browser ──HTTPS──> Coolify proxy (Traefik) ──> [ app container :3000 ]  ──>  [ PostgreSQL ]
                                                 web + API + migrations       Coolify database
```

---

## 0. How authentication works now (JWT, fully migrated)

Staff sign-in on the web, the mobile app, and the patient portal are **all JWT now** — Better Auth has
been removed from the codebase entirely.

| Who                                         | Token                                                  | Where it lives                                                        | Secret                              |
| ------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------- | ----------------------------------- |
| Staff on the web (admin, doctor, reception) | **Access JWT** (5 min) + **refresh JWT** (8 hr), HS256 | Two HttpOnly, SameSite=Lax cookies: `dental_access`, `dental_refresh` | `JWT_SECRET` / `JWT_REFRESH_SECRET` |
| Mobile app                                  | Access JWT, HS256                                      | `Authorization: Bearer <token>` header                                | `NEXTAUTH_SECRET`                   |
| Patient portal                              | JWT, HS256                                             | HttpOnly cookie, set after the phone OTP                              | `NEXTAUTH_SECRET`                   |

Notes for this deployment:

- **Three secrets now, all required: `NEXTAUTH_SECRET`, `JWT_SECRET`, `JWT_REFRESH_SECRET`.**
  `NEXTAUTH_SECRET` is unchanged from before this migration — the mobile app and the patient portal
  still sign with it. Staff web sign-in is the part that moved off Better Auth, onto its own pair of
  secrets: `JWT_SECRET` for access tokens and `JWT_REFRESH_SECRET` for refresh tokens, each different
  from the other and from `NEXTAUTH_SECRET`. The app refuses to start in production without all three.
- Every sign-in creates one `AuthSession` row in the database. A refresh token is honoured only while
  its row is live, and it rotates on every use: this is what makes sign-out, a password change, and
  deactivating a user actually take effect, not just the signature check.
- Refresh-token reuse (a token used after it already rotated, outside a 30-second grace window for
  requests in flight) revokes the whole session — the standard defence against a copied/stolen refresh
  token.
- The access token is short-lived (5 minutes) by design: a request is authenticated by verifying its
  signature, with **no database read**, which is what makes the API fast. Renewal from the refresh
  cookie happens automatically on the next request; the browser never sees an expiry.
- `JWT_ACCESS_TTL_SECONDS` and `JWT_REFRESH_TTL_SECONDS` are optional overrides (defaults: 300 and
  28800). Don't set the refresh TTL below a few minutes — it is also the floor for the rotation grace
  window to make sense.

---

## 1. Before you start

- A server with Coolify installed (v4), and a domain whose **A record points to the server IP**,
  e.g. `dental.example.com`.
- The repository connected to Coolify (GitHub App, or a deploy key for a private repo).
- **The database migration baseline must be committed.** The repo currently has no table-creating
  migration, so on an empty database the app would start with no tables. On any machine with Node and
  network access, run once from the repo root:

  ```bash
  npm ci --ignore-scripts
  mkdir -p prisma/migrations/20261209000000_postgres_baseline
  npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script \
    > prisma/migrations/20261209000000_postgres_baseline/migration.sql
  git add prisma/migrations && git commit -m "Add PostgreSQL baseline migration" && git push
  ```

  The file should be thousands of lines long and start with `-- CreateEnum`. It creates the
  `AuthSession` and `PasswordResetToken` tables the JWT layer uses. Do not skip this step.

Generate the secrets now (keep them somewhere safe; you will paste them into Coolify):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # NEXTAUTH_SECRET (mobile app + patient portal)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # JWT_SECRET (staff web access tokens)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"   # JWT_REFRESH_SECRET (staff web refresh tokens — different from JWT_SECRET)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"      # ENCRYPTION_KEY (64 hex chars)
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"      # CRON_SECRET
```

---

## 2. Create the project and the database

1. Coolify → **Projects → + Add** → name it `dental-erp`. Open the project and its **production** environment.
2. **+ New → Database → PostgreSQL** (version 17 or 16).
3. Fill in:
   - Name: `dental-db`
   - Username: `dental`
   - Password: a strong password (**letters and digits only**, so it needs no URL encoding)
   - Initial database: `dental_erp`
   - Leave **Make it publicly available** switched **off**. The app reaches it over the private Docker network.
4. Click **Start**. Wait until the status is **Running**.
5. On the database page, copy the **Postgres URL (internal)**. It looks like:
   `postgres://dental:PASSWORD@abc123xyz:5432/dental_erp`

   Change the start to `postgresql://` and keep the rest. This is your `DATABASE_URL`:

   `postgresql://dental:PASSWORD@abc123xyz:5432/dental_erp?connection_limit=10&pool_timeout=20`

   (`abc123xyz` is the container name Coolify generated. It is only reachable from other Coolify
   resources on the same server and network, which is what we want.)

---

## 3. Create the application (frontend + backend)

1. In the same project and environment: **+ New → Application**.
2. Pick your Git source, choose the repository `manikanta298/Dental-management-software` and branch `main`.
3. **Build Pack: Dockerfile.** Base directory `/`, Dockerfile location `/Dockerfile`.
4. **Ports Exposes: `3000`.**
5. **Domains:** `https://dental.example.com` (your domain). Coolify's proxy issues the HTTPS certificate.
6. **Health check** (optional, the image already has one): path `/api/health`, port `3000`.
7. Do **not** deploy yet. Set the variables first.

> **Same network:** the database and the application must be in the same environment and on the same
> server/destination (the default). If Coolify shows a "Connect to predefined network" option, leave it off.

---

## 4. Environment variables

Application → **Environment Variables**. Add each one; leave **Build Variable** unticked unless stated.

### Required

| Variable             | Value                                  | Notes                                                                                                                                                                                                                              |
| -------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`       | the `postgresql://...` URL from step 2 |                                                                                                                                                                                                                                    |
| `RUN_MIGRATIONS`     | `true`                                 | Applies database migrations on every start, before the server comes up. This keeps the schema in step with the code.                                                                                                               |
| `NEXTAUTH_URL`       | `https://dental.example.com`           | Exactly your public URL, with `https`, no trailing slash. Used to build the reset-password link, to decide whether cookies are marked `Secure`, and as the OIDC redirect base. A wrong value breaks password-reset emails and SSO. |
| `NEXTAUTH_SECRET`    | a base64 secret (see step 1)           | **Signs the mobile app and patient-portal tokens.** At least 32 characters. Changing it signs mobile and patient-portal sessions out, but does not affect staff web sessions.                                                      |
| `JWT_SECRET`         | a different base64 secret              | **Signs staff web access tokens.** At least 32 characters, and different from the other two secrets. Changing it signs out every staff web session.                                                                                |
| `JWT_REFRESH_SECRET` | a third base64 secret                  | **Signs staff web refresh tokens.** Must differ from `JWT_SECRET` and `NEXTAUTH_SECRET`. Changing it also signs out every staff web session.                                                                                       |
| `ENCRYPTION_KEY`     | 64 hex characters                      | Encrypts stored payment-gateway credentials. Losing it makes them unreadable.                                                                                                                                                      |
| `CRON_SECRET`        | the hex secret you generated           | Protects the `/api/cron/*` endpoints.                                                                                                                                                                                              |
| `STORAGE_DRIVER`     | `local`                                | Files go to the `/app/uploads` volume (step 5). Use S3 later for video.                                                                                                                                                            |

### Do not set

- **`NODE_ENV`**: the image sets it itself. Setting it in Coolify can make the build skip dev dependencies and fail.
- **`PORT`**: the image uses 3000.

### Optional (add when you are ready)

| Variable                                                                                  | Purpose                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `JWT_ACCESS_TTL_SECONDS`, `JWT_REFRESH_TTL_SECONDS`                                       | Override the 5-minute / 8-hour token lifetimes. Numbers, in seconds.                                                                                                                                                           |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`        | Email (password reset, invoices). Without them, emails are not sent.                                                                                                                                                           |
| `S3_*` (see `.env.production.example`) with `STORAGE_DRIVER=s3`                           | File and video storage in S3 or compatible storage                                                                                                                                                                             |
| `JITSI_DOMAIN`                                                                            | Tele-dentistry video rooms                                                                                                                                                                                                     |
| `OPENROUTER_API_KEY`, or `AI_PROVIDER` + `ANTHROPIC_API_KEY`                              | AI features                                                                                                                                                                                                                    |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` and `NEXT_PUBLIC_OIDC_ENABLED=true` | Single sign-on. Unchanged by the JWT migration: on success, SSO still ends with the same JWT session as a password sign-in. **`NEXT_PUBLIC_OIDC_ENABLED` must be ticked "Build Variable"** (it is compiled into the frontend). |
| `GOOGLE_CALENDAR_CLIENT_ID/_SECRET`, `OUTLOOK_CALENDAR_CLIENT_ID/_SECRET`                 | Calendar sync                                                                                                                                                                                                                  |
| `REDIS_URL`                                                                               | Shared rate limiting across several instances                                                                                                                                                                                  |
| `TRUSTED_PROXIES`                                                                         | Leave **unset** behind Coolify's single proxy. Only set it if you add a CDN in front.                                                                                                                                          |

---

## 5. Persistent storage

Application → **Storages → + Add → Volume Mount**:

- Name: `dental-uploads`
- Destination path: `/app/uploads`

Without it, uploaded files disappear on every redeploy.

---

## 6. Deploy

1. Click **Deploy**. The first build takes about 5 to 10 minutes.
2. Watch **Deployment logs**. You should see, in order:
   - the image build finishing,
   - `Applying database migrations...` then Prisma applying `postgres_baseline`,
   - `DentalERP API listening on http://0.0.0.0:3000 (219 routes, web app)`.
3. The status turns **Running (healthy)**.

---

## 7. Verify

```bash
curl -s https://dental.example.com/api/health      # {"status":"ok"...}   the app is up
curl -s https://dental.example.com/api/ready        # 200 means the database is reachable
curl -sI https://dental.example.com/dashboard       # 307 to /login when signed out
curl -s https://dental.example.com/api/auth/session # null when signed out, no error
```

Then open `https://dental.example.com/signup` and create the first account. It creates your clinic and
walks you through setup. After that you can sign in at `/login`. Open your browser's dev tools and
confirm two cookies are set after signing in: `dental_access` and `dental_refresh`, both `HttpOnly`.

---

## 8. After the first deploy

- **Automatic deploys:** Application → **Advanced → Auto Deploy** on. Every push to `main` rebuilds,
  migrates and restarts.
- **Backups:** Database → **Backups** → schedule (daily) and, ideally, an S3 destination.
- **Updating the schema later:** create a Prisma migration locally (`npx prisma migrate dev --name what_changed`),
  commit the new folder under `prisma/migrations/`, push. The deploy applies it automatically.
- **Rotating a secret:** `JWT_SECRET` / `JWT_REFRESH_SECRET` sign staff web sessions out immediately;
  `NEXTAUTH_SECRET` signs mobile and patient-portal sessions out immediately. Each is independent of
  the others. Do it deliberately, e.g. after a suspected leak, not routinely.
- **Rollback:** Application → **Deployments** → pick an earlier successful one → **Redeploy**.
  (Migrations are not undone; keep schema changes backward compatible.)
- **Logs:** Application → **Logs**.

---

## 9. Troubleshooting

| Symptom                                                                                                         | Likely cause and fix                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build fails at `npm ci` or with "vite: not found"                                                               | `NODE_ENV` was set in Coolify. Delete it.                                                                                                                                        |
| App logs `JWT_SECRET is not set (or shorter than 32 characters)` and refuses to start                           | Set `NEXTAUTH_SECRET`, `JWT_SECRET` and `JWT_REFRESH_SECRET` — all three, each 32+ characters, all different from each other.                                                    |
| Logs show `No migration found` or the app errors with "relation ... does not exist"                             | The baseline migration was not committed (section 1).                                                                                                                            |
| `P1001: Can't reach database server`                                                                            | Wrong host in `DATABASE_URL` (use the **internal** URL), or database and app are on different networks/servers.                                                                  |
| `P1000` authentication failed                                                                                   | Password mismatch, or special characters in the password that need URL-encoding.                                                                                                 |
| 502 / Bad Gateway                                                                                               | "Ports Exposes" is not `3000`, or the container is unhealthy. Check the logs.                                                                                                    |
| Login succeeds but every next request looks signed out                                                          | `NEXTAUTH_URL` doesn't match the domain you're browsing on `https`: cookies are marked `Secure` based on it, and a mismatch means the browser never sends them back over `http`. |
| Staff were all signed out at once                                                                               | `JWT_SECRET` or `JWT_REFRESH_SECRET` changed. Keep them constant across deploys.                                                                                                 |
| Mobile app / patient portal users were all signed out at once                                                   | `NEXTAUTH_SECRET` changed. Keep it constant across deploys.                                                                                                                      |
| A user who was just deactivated, or just changed their password, is still signed in elsewhere for a few minutes | Expected: their _access_ token (up to 5 minutes) is still valid by signature alone. Their _refresh_ token is already revoked, so the session ends the moment it tries to renew.  |
| Uploaded files vanish after redeploy                                                                            | The `/app/uploads` volume (section 5) is missing.                                                                                                                                |
| Password-reset email never arrives                                                                              | SMTP variables not set yet.                                                                                                                                                      |

---

## Notes

- Do not use `docker-compose.yml` as is on Coolify. It pulls images from `ghcr.io/abinauv/...`, which
  are not yours. The Dockerfile build above is the supported route.
- `.github/workflows/release.yml` and `deploy.yml` publish and deploy to that registry. Coolify builds from
  Git itself, so you can ignore them.
- Vercel demo mode (`docs/DEMO.md`) is separate, has its own mocked sign-in, and has no effect on this
  deployment.

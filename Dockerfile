FROM node:24-alpine AS base

# Stage 1: Install dependencies
FROM base AS deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
# The schema and prisma.config.ts are here because postinstall runs
# `prisma generate`.
COPY package.json package-lock.json* prisma.config.ts ./
COPY prisma ./prisma/
RUN npm ci

# Stage 2: Build the application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# The generated Prisma client is compiled into the API bundle, so it has to
# exist before the build. NEXT_PUBLIC_* values are inlined into the web app at
# build time, as before.
RUN npx prisma generate
RUN npm run build

# Production dependencies only: the API bundle keeps its npm packages external.
FROM base AS prod-deps
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
COPY package.json package-lock.json* prisma.config.ts ./
COPY prisma ./prisma/
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM deps AS prisma-cli
RUN mkdir -p /cli/node_modules && cd /app/node_modules && tar -cf - \
      prisma @prisma/config @prisma/debug @prisma/dev @prisma/engines \
      @prisma/engines-version @prisma/fetch-engine @prisma/studio-core \
      @standard-schema/spec c12 confbox deepmerge-ts defu destr dotenv empathic \
      exsolve fast-check get-port-please giget graceful-fs grammex graphmatch \
      jiti ohash pathe perfect-debounce pkg-types proper-lockfile pure-rand rc9 \
      remeda retry valibot zeptomatch \
    | tar -xf - -C /cli/node_modules

# Stage 4: Production runner
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache openssl
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 app

COPY --from=builder /app/prisma ./prisma
COPY --from=prod-deps --chown=app:nodejs /app/node_modules ./node_modules
# The Prisma CLI (for the compose `migrate` service) on top of the runtime packages.
COPY --from=prisma-cli /cli/node_modules/ /tmp/cli-modules/
RUN cp -rn /tmp/cli-modules/. ./node_modules/ && rm -rf /tmp/cli-modules
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder --chown=app:nodejs /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=app:nodejs /app/apps/web/dist ./apps/web/dist
COPY package.json ./
COPY --chown=app:nodejs scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh

RUN node node_modules/prisma/build/index.js migrate deploy --help > /dev/null
RUN mkdir -p uploads && chown app:nodejs uploads
VOLUME ["/app/uploads"]
USER app
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Liveness only: /api/health does not touch the database.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# One process: the Express API and the web app (apps/web/dist) with its page guard.
CMD ["sh", "docker-entrypoint.sh"]

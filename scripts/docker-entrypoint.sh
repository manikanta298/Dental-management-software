#!/bin/sh
# Container entrypoint. With RUN_MIGRATIONS=true it applies pending database
# migrations before starting the server, so every deploy keeps the schema in
# step with the code (Coolify and any single-container host). Prisma takes a
# lock, so several instances starting at once is safe. Left unset, it only starts
# the server (the Docker Compose setup runs migrations in its own `migrate` job).
set -e

if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
  echo "Applying database migrations..."
  node node_modules/prisma/build/index.js migrate deploy
fi

exec node --enable-source-maps apps/api/dist/server.mjs

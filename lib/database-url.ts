import { readFileSync } from 'node:fs'
import type { PoolConfig } from 'pg'

/**
 * Turns DATABASE_URL into settings for the node-postgres pool behind
 * Prisma's PostgreSQL adapter (lib/prisma.ts).
 *
 * The URL keeps the parameter names the app has always documented, which the
 * driver doesn't understand by those names:
 *
 *   connection_limit   pool size (default 10)
 *   pool_timeout       seconds to wait for a free connection (default 10)
 *   connect_timeout    seconds to wait for a new connection (default 5)
 *   sslmode            `disable` | `require` (encrypt, don't verify) |
 *                      `verify-full` (verify the server certificate)
 *   sslcert            CA certificate file to verify the server against
 *   schema             accepted for Prisma compatibility (handled by the adapter)
 *
 * Without `sslmode` or `sslcert` the connection is not encrypted, as on the
 * private network of the bundled Docker Compose setup.
 */
export function pgPoolConfig(databaseUrl: string): PoolConfig {
  let url: URL
  try {
    url = new URL(databaseUrl)
  } catch {
    throw new Error(
      'DATABASE_URL is not a valid URL (expected postgresql://user:password@host:5432/database)'
    )
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new Error(`DATABASE_URL must be a postgresql:// URL, not ${url.protocol}//`)
  }

  const params = url.searchParams
  const seconds = (name: string, fallback: number) => {
    const value = params.get(name)
    if (value === null || value === '') return fallback * 1000
    const n = Number(value)
    if (!Number.isFinite(n) || n < 0)
      throw new Error(`DATABASE_URL: ${name} must be a number of seconds`)
    return n * 1000
  }

  const config: PoolConfig = {
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, '')) || undefined,
    host: decodeURIComponent(url.hostname).replace(/^\[(.*)\]$/, '$1') || 'localhost',
    port: url.port ? Number(url.port) : 5432,
    // Time to wait for a free pooled connection (pg: connectionTimeoutMillis
    // covers establishing one; the larger of the two is used so neither
    // documented setting is silently ignored).
    connectionTimeoutMillis: Math.max(seconds('pool_timeout', 10), seconds('connect_timeout', 5)),
  }

  const limit = params.get('connection_limit')
  if (limit) {
    const n = Number(limit)
    if (!Number.isInteger(n) || n < 1)
      throw new Error('DATABASE_URL: connection_limit must be a whole number above 0')
    config.max = n
  } else {
    config.max = 10
  }

  const sslmode = params.get('sslmode')
  const sslcert = params.get('sslcert')
  if (sslmode && !['disable', 'require', 'verify-full'].includes(sslmode)) {
    throw new Error('DATABASE_URL: sslmode must be disable, require or verify-full')
  }
  if (sslmode !== 'disable' && (sslmode || sslcert)) {
    config.ssl = {
      rejectUnauthorized: sslmode === 'verify-full' || (!sslmode && !!sslcert),
      ...(sslcert ? { ca: readFileSync(sslcert) } : {}),
    }
  }

  return config
}

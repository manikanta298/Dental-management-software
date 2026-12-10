import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client'
import { pgPoolConfig } from './database-url'
import { withAuditLog } from './audit-log'
import { withCaseInsensitiveSearch } from './case-insensitive-search'

type Adapter = NonNullable<ConstructorParameters<typeof PrismaClient>[0]['adapter']>

// Prisma 7 talks to PostgreSQL through a JavaScript driver (node-postgres)
// instead of its own engine; DATABASE_URL is translated into the driver's
// settings.
function createAdapter(): Adapter {
  const url = process.env.DATABASE_URL
  if (!url) {
    // `next build` loads this module without a database. Fail on first use,
    // as Prisma did before, rather than on import.
    return {
      provider: 'postgres',
      adapterName: '@prisma/adapter-pg',
      connect: () => Promise.reject(new Error('DATABASE_URL is not set')),
    }
  }
  return new PrismaPg(pgPoolConfig(url))
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Every write to a clinic table goes into the audit log (lib/audit-log.ts).
export const prisma =
  globalForPrisma.prisma ??
  withAuditLog(
    withCaseInsensitiveSearch(
      new PrismaClient({
        adapter: createAdapter(),
        log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
      })
    )
  )

// One client per process, in production too: Next.js bundles this module into
// several server chunks (route handlers, pages, proxy.ts), and each copy would
// otherwise open its own pool of connection_limit connections.
globalForPrisma.prisma = prisma

export default prisma

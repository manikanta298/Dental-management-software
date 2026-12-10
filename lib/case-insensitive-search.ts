import type { PrismaClient } from './generated/prisma/client'

/**
 * MySQL's default collation compares text case-insensitively, so every
 * `contains` / `startsWith` / `endsWith` filter in the app (patient search,
 * inventory search, ...) has always matched regardless of case. PostgreSQL
 * compares case-sensitively unless a filter says `mode: 'insensitive'`.
 *
 * Rather than editing ~135 call sites (and with them, business logic), this
 * client extension adds `mode: 'insensitive'` to those filters, so search
 * behaves exactly as it did on MySQL.
 */
const TEXT_OPS = ['contains', 'startsWith', 'endsWith'] as const

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object') return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

export function insensitive<T>(node: T): T {
  if (Array.isArray(node)) return node.map(insensitive) as unknown as T
  if (!isPlainObject(node)) return node
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) out[key] = insensitive(value)
  if (TEXT_OPS.some((op) => typeof out[op] === 'string') && out.mode === undefined) {
    out.mode = 'insensitive'
  }
  return out as T
}

export function withCaseInsensitiveSearch(base: PrismaClient): PrismaClient {
  return base.$extends({
    name: 'case-insensitive-search',
    query: {
      $allModels: {
        $allOperations({ args, query }) {
          if (!args || typeof args !== 'object') return query(args)
          // Only filters are rewritten; written values (`data`) are never touched.
          const { data, create, update, ...rest } = args as Record<string, unknown>
          const next: Record<string, unknown> = insensitive(rest)
          if (data !== undefined) next.data = data
          if (create !== undefined) next.create = create
          if (update !== undefined) next.update = update
          return query(next as typeof args)
        },
      },
    },
  }) as unknown as PrismaClient
}

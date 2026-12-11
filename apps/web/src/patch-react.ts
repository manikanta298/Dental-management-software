import React from 'react'

/**
 * React calls whatever an effect returns when the effect is cleaned up, and
 * throws "x is not a function" if that value is not a function. Some code
 * returns a value by accident (a promise, the result of a browser API, an
 * arrow function around an assignment), which only blows up later, on unmount,
 * and only in production builds.
 *
 * This keeps just the cleanup functions and drops anything else, as React
 * 17 and earlier did. It must be the first import of main.tsx, so it runs
 * before any library captures useEffect.
 */
type Effect = (...args: never[]) => unknown
const warned = new Set<string>()

function guard<T extends (effect: Effect, deps?: unknown[]) => void>(original: T): T {
  return ((effect: Effect, deps?: unknown[]) =>
    original(
      ((...args: never[]) => {
        const result = effect(...args)
        if (typeof result === 'function') return result
        if (result !== undefined && import.meta.env.DEV) {
          const where = String(effect).slice(0, 120)
          if (!warned.has(where)) {
            warned.add(where)
            console.warn('An effect returned a non-function (ignored):', where)
          }
        }
        return undefined
      }) as never,
      deps
    )) as T
}

const r = React as unknown as Record<string, unknown>
for (const name of ['useEffect', 'useLayoutEffect', 'useInsertionEffect'] as const) {
  if (typeof r[name] === 'function') r[name] = guard(r[name] as never)
}

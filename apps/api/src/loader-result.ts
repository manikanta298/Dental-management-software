import { NextResponse } from 'next/server'

/**
 * What a "loader" answers. Loaders carry the server-side half of what used to
 * be Next.js server components (layouts and pages that read the session or the
 * database before rendering). The logic is the original code, unchanged; the
 * only difference is that `redirect(x)` / `notFound()` are returned as data and
 * the React Router page performs them.
 */
export type LoaderResult<T> = { redirect: string } | { notFound: true } | { data: T }

export function loaderResponse<T>(result: LoaderResult<T>) {
  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'private, no-cache, no-store, max-age=0, must-revalidate' },
  })
}

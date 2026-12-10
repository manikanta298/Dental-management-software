import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useTranslations } from 'use-intl'
import { useRefresh } from './refresh'
import { NotFound } from './not-found'

/** Same envelope as apps/api/src/loader-result.ts. */
type LoaderResult<T> = { redirect: string } | { notFound: true } | { data: T }
type State<T> =
  { status: 'loading' } | { status: 'error' } | ({ status: 'ready' } & LoaderResult<T>)

export function useLoader<T>(path: string): State<T> {
  const { version } = useRefresh()
  const [state, setState] = useState<State<T>>({ status: 'loading' })

  useEffect(() => {
    let alive = true
    // Keep what is on screen while a refresh() re-reads it.
    setState((s) => (s.status === 'ready' ? s : { status: 'loading' }))
    fetch(path, { credentials: 'include', headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${path}: ${r.status}`))))
      .then((result: LoaderResult<T>) => alive && setState({ status: 'ready', ...result }))
      .catch(() => alive && setState({ status: 'error' }))
    return () => {
      alive = false
    }
  }, [path, version])

  return state
}

/**
 * Renders once the server side of a layout or page has answered: performs its
 * redirect, shows the 404, or hands the data to `children`. Nothing below it
 * renders (or calls the API) before that, as with a server component.
 */
export function Loaded<T>({ path, children }: { path: string; children: (data: T) => ReactNode }) {
  const state = useLoader<T>(path)
  if (state.status === 'loading') return null
  if (state.status === 'error') return <LoadError />
  if ('redirect' in state) return <Navigate to={state.redirect} replace />
  if ('notFound' in state) return <NotFound />
  return <>{children(state.data)}</>
}

function LoadError() {
  return (
    <div style={{ padding: '2rem', textAlign: 'center' }}>
      <p>Something went wrong. Please reload the page.</p>
    </div>
  )
}

/** Next.js's `metadata.title` with the root layout's `%s | DentalERP` template. */
export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    if (!title) return
    const previous = document.title
    document.title = `${title} | DentalERP`
    return () => {
      document.title = previous
    }
  }, [title])
}

export function useTitle(namespace: string, key = 'title') {
  const t = useTranslations(namespace)
  return t(key)
}

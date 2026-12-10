import { useMemo } from 'react'
import {
  useLocation,
  useNavigate,
  useParams as useRRParams,
  useSearchParams as useRRSearchParams,
} from 'react-router'
import { useRefresh } from '../refresh'

/** Stand-in for `next/navigation`, backed by React Router (aliased in by vite.config.ts). */
export function useRouter() {
  const navigate = useNavigate()
  const { refresh } = useRefresh()
  return useMemo(
    () => ({
      push: (href: string, _options?: { scroll?: boolean }) => void navigate(href),
      replace: (href: string, _options?: { scroll?: boolean }) =>
        void navigate(href, { replace: true }),
      back: () => void navigate(-1),
      forward: () => void navigate(1),
      refresh,
      prefetch: (_href: string) => {},
    }),
    [navigate, refresh]
  )
}

export function usePathname(): string {
  return useLocation().pathname
}

export function useSearchParams(): URLSearchParams {
  const [params] = useRRSearchParams()
  return params
}

export function useParams<
  T extends Record<string, string | string[]> = Record<string, string | string[]>,
>(): T {
  const params = useRRParams()
  // Next.js hands catch-all segments over as arrays.
  return useMemo(() => {
    const out: Record<string, string | string[] | undefined> = { ...params }
    if (typeof out['*'] === 'string') out['*'] = (out['*'] as string).split('/')
    return out as T
  }, [params])
}

export function useSelectedLayoutSegment(): string | null {
  const first = useLocation().pathname.split('/').filter(Boolean)[0]
  return first ?? null
}

/** Not usable from client components in Next.js either; kept so imports resolve. */
export function redirect(_url: string): never {
  throw new Error(
    'redirect() is only available in server loaders; use <Navigate> or router.push() in the browser'
  )
}
export function notFound(): never {
  throw new Error('notFound() is only available in server loaders')
}

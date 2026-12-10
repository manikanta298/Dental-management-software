import { forwardRef, type AnchorHTMLAttributes } from 'react'
import { Link as RouterLink } from 'react-router'

type UrlObject = {
  pathname?: string
  query?: Record<string, string | number | boolean | undefined>
  hash?: string
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href: string | UrlObject
  replace?: boolean
  scroll?: boolean
  prefetch?: boolean | null
  shallow?: boolean
  passHref?: boolean
  legacyBehavior?: boolean
  locale?: string | false
}

function toHref(href: string | UrlObject): string {
  if (typeof href === 'string') return href
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(href.query ?? {}))
    if (v !== undefined) query.set(k, String(v))
  const qs = query.toString()
  return `${href.pathname ?? ''}${qs ? `?${qs}` : ''}${href.hash ? `#${href.hash.replace(/^#/, '')}` : ''}`
}

/** Stand-in for `next/link`, backed by React Router (aliased in by vite.config.ts). */
const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  {
    href,
    replace,
    scroll: _scroll,
    prefetch: _prefetch,
    shallow: _shallow,
    passHref: _passHref,
    legacyBehavior: _legacy,
    locale: _locale,
    ...rest
  },
  ref
) {
  const to = toHref(href)
  // Full URLs, mailto:/tel:, and file-style paths leave the router.
  if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(to)) return <a ref={ref} href={to} {...rest} />
  return <RouterLink ref={ref} to={to} replace={replace} {...rest} />
})

export default Link

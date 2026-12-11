import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { NextIntlClientProvider } from 'next-intl'
import { Toaster } from '@/components/ui/toaster'
import { Providers } from '@/components/providers'
import { RefreshContext } from './refresh'

// Demo mode only: the dummy-login helper. Not part of production bundles.
const DemoBanner =
  import.meta.env.VITE_DEMO_MODE === 'true'
    ? lazy(() => import('./demo/demo-banner').then((m) => ({ default: m.DemoBanner })))
    : null

interface Boot {
  locale: string
  timeZone: string
  messages: Record<string, unknown>
}
declare global {
  interface Window {
    __BOOT__: Boot
  }
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

/**
 * Was app/layout.tsx. The locale and messages the root layout resolved on the
 * server arrive with the page (window.__BOOT__, injected by the API server from
 * the same lib/i18n/request.ts) and are re-read on router.refresh().
 */
export function Root() {
  const [boot, setBoot] = useState<Boot>(window.__BOOT__)
  const [version, setVersion] = useState(0)

  const refresh = useCallback(() => {
    fetch('/api/loaders/boot', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((next: Boot | null) => next && setBoot(next))
      .catch(() => {})
      .finally(() => setVersion((v) => v + 1))
  }, [])

  useEffect(() => {
    document.documentElement.lang = boot.locale
  }, [boot.locale])

  const value = useMemo(() => ({ version, refresh }), [version, refresh])

  return (
    <RefreshContext.Provider value={value}>
      <NextIntlClientProvider
        locale={boot.locale}
        timeZone={boot.timeZone}
        messages={boot.messages as never}
      >
        <Providers>
          <ScrollToTop />
          <Outlet />
          <Toaster />
          {DemoBanner && (
            <Suspense fallback={null}>
              <DemoBanner />
            </Suspense>
          )}
        </Providers>
      </NextIntlClientProvider>
    </RefreshContext.Provider>
  )
}

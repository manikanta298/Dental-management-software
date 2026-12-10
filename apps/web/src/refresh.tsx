import { createContext, useContext } from 'react'

/**
 * Next.js's router.refresh() re-ran the server components: layouts and pages
 * re-read the session and database, and the root layout re-resolved the
 * locale. Here that is a version counter every loader depends on, plus a
 * re-fetch of the locale and messages (see root.tsx).
 */
export const RefreshContext = createContext<{ version: number; refresh: () => void }>({
  version: 0,
  refresh: () => {},
})

export const useRefresh = () => useContext(RefreshContext)

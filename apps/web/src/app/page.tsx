'use client'

import { Loaded } from '@/apps/web/src/loader'

// The "/" page: the loader (apps/api/src/routes/loaders/root) decides between
// /dashboard and /login from the session, as the server page did.
export default function RootPage() {
  return <Loaded<null> path="/api/loaders/root">{() => null}</Loaded>
}

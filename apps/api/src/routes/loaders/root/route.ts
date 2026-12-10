// Was app/page.tsx (the "/" page).
import { getServerSession } from '@/lib/auth'
import { loaderResponse } from '../../../loader-result'

export async function GET() {
  const session = await getServerSession()

  if (session?.user) {
    return loaderResponse({ redirect: '/dashboard' })
  }

  return loaderResponse({ redirect: '/login' })
}

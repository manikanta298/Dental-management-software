import { NextRequest, NextResponse } from 'next/server'
import { getStaffUserFromToken, STAFF_AUTH_COOKIE } from '@/lib/auth'

// Routes that require specific roles.
const roleRoutes: Record<string, string[]> = {
  '/settings': ['ADMIN'],
  '/staff': ['ADMIN'],
  '/inventory': ['ADMIN'],
  '/billing': ['ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'],
  '/lab': ['ADMIN', 'DOCTOR', 'LAB_TECH'],
  '/treatments': ['ADMIN', 'DOCTOR'],
  '/reports': ['ADMIN', 'ACCOUNTANT', 'DOCTOR'],
  '/communications': ['ADMIN', 'RECEPTIONIST'],
}

// Patient-facing routes use their own OTP cookie and must not be gated by staff JWT.
const publicRoutes = [
  '/login',
  '/forgot-password',
  '/reset-password',
  '/signup',
  '/verify-email',
  '/invite/accept',
  '/portal',
  '/pay',
]

export default async function proxy(req: NextRequest) {
  const { nextUrl } = req
  const pathname = nextUrl.pathname

  // Demo JWTs are read-only: block writes across API routes and server actions.
  if (pathname.startsWith('/api/')) {
    const apiToken = req.cookies.get(STAFF_AUTH_COOKIE)?.value
    const apiUser = apiToken ? await getStaffUserFromToken(apiToken) : null
    if (
      apiUser?.isDemo &&
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      pathname !== '/api/auth/logout'
    ) {
      return NextResponse.json({ error: 'Demo access is read-only' }, { status: 403 })
    }
    return NextResponse.next()
  }

  const token = req.cookies.get(STAFF_AUTH_COOKIE)?.value
  const user = token ? await getStaffUserFromToken(token) : null
  const isLoggedIn = !!user

  if (user?.isDemo && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return NextResponse.json({ error: 'Demo access is read-only' }, { status: 403 })
  }

  const isPublicRoute = publicRoutes.some((route) => pathname.startsWith(route))
  const isLandingPage = pathname === '/'

  if (isPublicRoute || isLandingPage) {
    if (isLoggedIn && (pathname === '/login' || pathname === '/signup' || pathname === '/')) {
      return NextResponse.redirect(new URL('/dashboard', nextUrl))
    }
    return NextResponse.next()
  }

  if (!isLoggedIn) {
    const loginUrl = new URL('/login', nextUrl)
    loginUrl.searchParams.set('callbackUrl', pathname)
    return NextResponse.redirect(loginUrl)
  }

  if (pathname.startsWith('/onboarding')) return NextResponse.next()

  const gatedPrefix = Object.keys(roleRoutes).find((prefix) => pathname.startsWith(prefix))
  if (gatedPrefix && !roleRoutes[gatedPrefix].includes(user.role)) {
    return NextResponse.redirect(new URL('/dashboard', nextUrl))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|public|api/health|api/ready).*)',
  ],
}

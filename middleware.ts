import { NextResponse, type NextRequest } from 'next/server'

import { isMutatingMethod, originAllowed, SESSION_COOKIE } from '@/lib/session-gate'

export const runtime = 'nodejs'

function hasSessionCookie(request: NextRequest): boolean {
  const token = request.cookies.get(SESSION_COOKIE)?.value
  return Boolean(token && token.length >= 32)
}

function isPublicPage(pathname: string): boolean {
  return pathname === '/login' || pathname.startsWith('/login/')
}

function isLoginApi(request: NextRequest): boolean {
  return request.nextUrl.pathname === '/api/auth/login' && request.method === 'POST'
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isMutatingMethod(request.method)) {
    const allowed = originAllowed({
      host: request.headers.get('host'),
      forwardedHost: request.headers.get('x-forwarded-host'),
      origin: request.headers.get('origin'),
      referer: request.headers.get('referer'),
    })
    if (!allowed) {
      return NextResponse.json({ error: 'bad_origin' }, { status: 403 })
    }
  }

  if (isLoginApi(request) || isPublicPage(pathname)) {
    return NextResponse.next()
  }

  if (pathname.startsWith('/api/')) {
    if (!hasSessionCookie(request)) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }
    return NextResponse.next()
  }

  if (!hasSessionCookie(request)) {
    const next = request.nextUrl.pathname + request.nextUrl.search
    const login = request.nextUrl.clone()
    login.pathname = '/login'
    login.search = ''
    login.searchParams.set('next', next)
    return NextResponse.redirect(login)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$).*)'],
}

import { NextRequest, NextResponse } from 'next/server'

import { loginWithPassword, sessionCookieOptions, SESSION_COOKIE } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 })
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const result = await loginWithPassword(request, record.email, record.password)
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        ...(result.retry_after_sec != null ? { retry_after_sec: result.retry_after_sec } : {}),
      },
      {
        status: result.status,
        headers: result.retry_after_sec != null ? { 'Retry-After': String(result.retry_after_sec) } : undefined,
      }
    )
  }

  const response = NextResponse.json({ user: result.user })
  response.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions())
  return response
}

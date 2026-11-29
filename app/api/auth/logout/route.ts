import { NextRequest, NextResponse } from 'next/server'

import { revokeCurrentSession, SESSION_COOKIE } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  await revokeCurrentSession(request)
  const response = new NextResponse(null, { status: 204 })
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  return response
}

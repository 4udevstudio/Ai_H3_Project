import { NextRequest, NextResponse } from 'next/server'

import { clearSessionCookie, deleteSessionToken } from '@/lib/auth'
import { SESSION_COOKIE } from '@/lib/session-cookie'

export async function POST(request: NextRequest) {
  await deleteSessionToken(request.cookies.get(SESSION_COOKIE)?.value)
  const response = new NextResponse(null, { status: 204 })
  clearSessionCookie(response)
  return response
}

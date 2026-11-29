import { NextRequest, NextResponse } from 'next/server'

import {
  applySessionCookie,
  clientIp,
  createSession,
  ensureBootstrapAdmin,
  loginPolicyBlock,
  normalizeEmail,
  toPublicUser,
  verifyPassword,
} from '@/lib/auth'
import {
  clearLoginFailures,
  loginRateKey,
  loginRetryAfterSec,
  recordLoginFailure,
} from '@/lib/login-rate-limit'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  let body: { email?: unknown; password?: unknown }
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown }
  } catch {
    return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 })
  }

  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const key = loginRateKey(clientIp(request), email || 'unknown')
  const retry = loginRetryAfterSec(key)
  if (retry !== null) {
    return NextResponse.json({ error: 'too_many_attempts', retry_after_sec: retry }, { status: 429 })
  }

  const policy = loginPolicyBlock(password)
  if (policy) return NextResponse.json({ error: policy }, { status: 403 })

  await ensureBootstrapAdmin()
  const user = email ? await prisma.user.findUnique({ where: { email } }) : null
  const matches = user ? await verifyPassword(password, user.passwordHash) : false
  if (!user || !matches) {
    recordLoginFailure(key)
    return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 })
  }
  if (user.disabled) return NextResponse.json({ error: 'account_disabled' }, { status: 403 })

  clearLoginFailures(key)
  const token = await createSession(user.id, request)
  const response = NextResponse.json({
    user: toPublicUser({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role === 'ADMIN' ? 'ADMIN' : 'USER',
    }),
  })
  applySessionCookie(response, token, request)
  return response
}

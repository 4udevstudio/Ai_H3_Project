/**
 * Node-runtime sessions. Do not import this from middleware.ts.
 */
import { createHash, randomBytes } from 'node:crypto'

import type { NextRequest, NextResponse } from 'next/server'

import { hashPassword, verifyPassword } from '@/lib/password'
import { prisma } from '@/lib/prisma'
import { SESSION_COOKIE, SESSION_MAX_AGE_SEC } from '@/lib/session-cookie'

export type UserRole = 'ADMIN' | 'USER'

export type AuthUser = {
  id: string
  email: string
  name: string | null
  role: UserRole
}

export class AuthError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

type CookieSource = {
  cookies: { get: (name: string) => { value: string } | undefined }
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export function asRole(value: string | null | undefined): UserRole {
  return value === 'ADMIN' ? 'ADMIN' : 'USER'
}

export function loginPolicyBlock(password: string): 'default_password_blocked' | 'seed_password_unset' | null {
  if (password === 'changeme') return 'default_password_blocked'
  const seed = (process.env.SEED_ADMIN_PASSWORD ?? '').trim()
  if (process.env.NODE_ENV === 'production' && seed.length < 12) return 'seed_password_unset'
  return null
}

export function warnIfInsecureSeed(): void {
  const seed = (process.env.SEED_ADMIN_PASSWORD ?? '').trim()
  if (!seed || seed === 'changeme' || seed.length < 12) {
    console.warn(
      '[ReelFire] SEED_ADMIN_PASSWORD is missing, shorter than 12 characters, or "changeme". ' +
        'Login with "changeme" is refused. In production, every login is refused until ' +
        'SEED_ADMIN_PASSWORD is at least 12 characters. Set it and run `npx prisma db seed`, or `npm run create-admin`.'
    )
  }
}

export function cookieSecure(request: { headers: Headers; nextUrl?: { protocol: string } }): boolean {
  const hostHeader = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '')
    .split(',')[0]
    ?.trim() ?? ''
  const hostname = hostHeader.split(':')[0]?.toLowerCase() ?? ''
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') return false
  const forwarded = (request.headers.get('x-forwarded-proto') || '').split(',')[0]?.trim().toLowerCase()
  if (forwarded === 'https') return true
  return request.nextUrl?.protocol === 'https:'
}

export function applySessionCookie(response: NextResponse, token: string, request: NextRequest): void {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSecure(request),
    path: '/',
    maxAge: SESSION_MAX_AGE_SEC,
  })
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

export async function ensureBootstrapAdmin(): Promise<void> {
  const email = normalizeEmail(process.env.ADMIN_EMAIL ?? '')
  const password = process.env.ADMIN_PASSWORD ?? ''
  if (!email || password.length < 12 || password === 'changeme') return
  if ((await prisma.user.count()) > 0) return
  await prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
      name: 'ReelFire Admin',
    },
  })
}

export async function getCurrentUser(req?: Request | NextRequest): Promise<AuthUser | null> {
  const token = await readToken(req)
  if (!token) return null
  return userFromToken(token)
}

export async function requireUser(req?: Request | NextRequest): Promise<AuthUser> {
  const user = await getCurrentUser(req)
  if (!user) throw new AuthError(401, 'unauthenticated')
  return user
}

export async function requireAdmin(req?: Request | NextRequest): Promise<AuthUser> {
  const user = await requireUser(req)
  if (user.role !== 'ADMIN') throw new AuthError(403, 'forbidden')
  return user
}

export async function createSession(userId: string, request: NextRequest): Promise<string> {
  const token = newSessionToken()
  const now = new Date()
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashSessionToken(token),
      expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_SEC * 1000),
      lastSeenAt: now,
      ip: clientIp(request),
      userAgent: request.headers.get('user-agent'),
    },
  })
  await prisma.user.update({ where: { id: userId }, data: { lastLoginAt: now } })
  return token
}

export async function deleteSessionToken(token: string | undefined): Promise<void> {
  if (!token) return
  await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } })
}

export async function deleteUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } })
}

export function clientIp(request: { headers: Headers }): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return request.headers.get('x-real-ip')?.trim() || 'local'
}

export function toPublicUser(user: AuthUser) {
  return { id: user.id, email: user.email, name: user.name, role: user.role }
}

async function userFromToken(token: string): Promise<AuthUser | null> {
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { user: true },
  })
  if (!session) return null
  const now = new Date()
  if (session.expiresAt.getTime() <= now.getTime() || session.user.disabled) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined)
    return null
  }
  await prisma.session.update({
    where: { id: session.id },
    data: {
      expiresAt: new Date(now.getTime() + SESSION_MAX_AGE_SEC * 1000),
      lastSeenAt: now,
    },
  })
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: asRole(session.user.role),
  }
}

async function readToken(req?: Request | NextRequest): Promise<string | null> {
  if (req && 'cookies' in req && typeof (req as CookieSource).cookies?.get === 'function') {
    return (req as CookieSource).cookies.get(SESSION_COOKIE)?.value ?? null
  }
  try {
    const { cookies } = await import('next/headers')
    const jar = await cookies()
    return jar.get(SESSION_COOKIE)?.value ?? null
  } catch {
    return null
  }
}

export { verifyPassword }

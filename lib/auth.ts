/**
 * Cookie sessions for ReelFire.
 * The Session table stores only the SHA-256 of the cookie token.
 * Passwords are bcryptjs with 10 salt rounds, matching prisma/seed.ts.
 */

import { createHash, randomBytes } from 'crypto'

import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'

import { prisma } from '@/lib/prisma'
import { SESSION_COOKIE } from '@/lib/session-gate'

export { SESSION_COOKIE }

const BCRYPT_ROUNDS = 10
const SESSION_MS = 7 * 24 * 60 * 60 * 1000
const SESSION_SECONDS = 7 * 24 * 60 * 60
const REFRESH_WHEN_REMAINING_MS = 6 * 24 * 60 * 60 * 1000
const SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 200
export const REFUSED_PASSWORD = 'changeme'

export type Role = 'ADMIN' | 'USER'

export type SessionUser = {
  id: string
  email: string
  name: string | null
  role: Role
}

export type AdminUserJson = SessionUser & {
  is_active: boolean
  created_at: string
  last_login_at: string | null
}

type LoginFailure = {
  ok: false
  status: 401 | 403 | 429
  error: 'invalid_credentials' | 'account_disabled' | 'too_many_attempts'
  retry_after_sec?: number
}

export type LoginResult = { ok: true; user: SessionUser; token: string } | LoginFailure

type AttemptBucket = { failures: number[] }

const attempts = new Map<string, AttemptBucket>()
let dummyHash: string | null = null

function loginMaxAttempts(): number {
  const raw = Number(process.env.AUTH_LOGIN_MAX_ATTEMPTS ?? 8)
  if (!Number.isFinite(raw) || raw < 1) return 8
  return Math.floor(raw)
}

function loginWindowMs(): number {
  const raw = Number(process.env.AUTH_LOGIN_WINDOW_SEC ?? 900)
  if (!Number.isFinite(raw) || raw < 1) return 900_000
  return Math.floor(raw) * 1000
}

export function resetLoginRateLimit(): void {
  attempts.clear()
}

export function clientIp(request: Request): string {
  const cf = request.headers.get('cf-connecting-ip')?.trim()
  if (cf) return cf.slice(0, 128)
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first.slice(0, 128)
  }
  const real = request.headers.get('x-real-ip')?.trim()
  if (real) return real.slice(0, 128)
  return 'local'
}

function attemptKey(ip: string, email: string): string {
  return `${ip}\n${email}`
}

function prune(bucket: AttemptBucket, now: number): void {
  const windowMs = loginWindowMs()
  bucket.failures = bucket.failures.filter((stamp) => now - stamp < windowMs)
}

function retryAfterSec(bucket: AttemptBucket, now: number): number {
  const oldest = bucket.failures[0] ?? now
  const remain = oldest + loginWindowMs() - now
  return Math.max(1, Math.ceil(remain / 1000))
}

function blocked(ip: string, email: string, now: number): number | null {
  const bucket = attempts.get(attemptKey(ip, email))
  if (!bucket) return null
  prune(bucket, now)
  if (bucket.failures.length >= loginMaxAttempts()) return retryAfterSec(bucket, now)
  return null
}

function recordFailure(ip: string, email: string, now: number): void {
  const key = attemptKey(ip, email)
  const bucket = attempts.get(key) ?? { failures: [] }
  prune(bucket, now)
  bucket.failures.push(now)
  attempts.set(key, bucket)
}

function clearFailures(ip: string, email: string): void {
  attempts.delete(attemptKey(ip, email))
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function newSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_SECONDS,
  }
}

export function isRole(value: unknown): value is Role {
  return value === 'ADMIN' || value === 'USER'
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (!email || email.length > 320 || /\s/.test(email) || !email.includes('@')) return null
  return email
}

export function passwordProblem(password: unknown): 'password_too_short' | 'password_not_allowed' | null {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) return 'password_too_short'
  if (password.length > MAX_PASSWORD_LENGTH) return 'password_too_short'
  if (password === REFUSED_PASSWORD) return 'password_not_allowed'
  return null
}

async function dummyPasswordHash(): Promise<string> {
  if (!dummyHash) dummyHash = await bcrypt.hash('reelfire-dummy-not-a-password', BCRYPT_ROUNDS)
  return dummyHash
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

function toSessionUser(row: { id: string; email: string; name: string | null; role: string }): SessionUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === 'ADMIN' ? 'ADMIN' : 'USER',
  }
}

export function toAdminJson(row: {
  id: string
  email: string
  name: string | null
  role: string
  disabled: boolean
  createdAt: Date
  lastLoginAt: Date | null
}): AdminUserJson {
  return {
    ...toSessionUser(row),
    is_active: !row.disabled,
    created_at: row.createdAt.toISOString(),
    last_login_at: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
  }
}

export async function loginWithPassword(request: Request, emailRaw: unknown, passwordRaw: unknown): Promise<LoginResult> {
  const email = normalizeEmail(emailRaw) ?? ''
  const ip = clientIp(request)
  const now = Date.now()
  const wait = blocked(ip, email || 'unknown', now)
  if (wait != null) {
    return { ok: false, status: 429, error: 'too_many_attempts', retry_after_sec: wait }
  }

  const password = typeof passwordRaw === 'string' ? passwordRaw : ''
  const refused = password === REFUSED_PASSWORD || password.length === 0 || password.length > MAX_PASSWORD_LENGTH
  const user = email
    ? await prisma.user.findUnique({ where: { email } })
    : null
  const hash = user?.passwordHash || (await dummyPasswordHash())
  const matches = refused ? false : await bcrypt.compare(password, hash)
  if (!user || !matches || refused) {
    if (!refused && user) {
      // compare already ran
    } else if (!user) {
      await bcrypt.compare(password || 'x', hash)
    }
    recordFailure(ip, email || 'unknown', now)
    return { ok: false, status: 401, error: 'invalid_credentials' }
  }

  if (user.disabled) {
    recordFailure(ip, email, now)
    return { ok: false, status: 403, error: 'account_disabled' }
  }

  clearFailures(ip, email)
  const token = newSessionToken()
  const expiresAt = new Date(now + SESSION_MS)
  await prisma.$transaction([
    prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(token),
        expiresAt,
        lastSeenAt: new Date(now),
        ip,
        userAgent: request.headers.get('user-agent')?.slice(0, 400) ?? null,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(now) },
    }),
  ])

  return { ok: true, user: toSessionUser(user), token }
}

async function readToken(request?: Request): Promise<string | null> {
  try {
    const jar = await cookies()
    const fromJar = jar.get(SESSION_COOKIE)?.value
    if (fromJar) return fromJar
  } catch {
    // cookies() is unavailable outside a Next.js request scope
  }
  if (!request) return null
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join('='))
  }
  return null
}

export async function getCurrentUser(request?: Request): Promise<SessionUser | null> {
  const token = await readToken(request)
  if (!token || token.length < 32) return null

  const tokenHash = hashSessionToken(token)
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true },
  })
  if (!session) return null
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined)
    return null
  }
  if (session.user.disabled) {
    await prisma.session.deleteMany({ where: { userId: session.userId } }).catch(() => undefined)
    return null
  }

  const now = Date.now()
  const remaining = session.expiresAt.getTime() - now
  const seenStale =
    !session.lastSeenAt || now - session.lastSeenAt.getTime() >= SEEN_WRITE_INTERVAL_MS
  const shouldSlide = remaining < REFRESH_WHEN_REMAINING_MS
  if (seenStale || shouldSlide) {
    const expiresAt = shouldSlide ? new Date(now + SESSION_MS) : session.expiresAt
    await prisma.session.update({
      where: { id: session.id },
      data: {
        lastSeenAt: new Date(now),
        ...(shouldSlide ? { expiresAt } : {}),
      },
    })
    if (shouldSlide) {
      try {
        const jar = await cookies()
        jar.set(SESSION_COOKIE, token, sessionCookieOptions())
      } catch {
        // Route handlers that only read the session still keep the database expiry.
      }
    }
  }

  return toSessionUser(session.user)
}

export async function revokeCurrentSession(request?: Request): Promise<void> {
  const token = await readToken(request)
  if (!token) return
  await prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } })
}

export async function changePassword(
  request: Request,
  currentPassword: unknown,
  newPassword: unknown
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const user = await getCurrentUser(request)
  if (!user) return { ok: false, status: 401, error: 'unauthorized' }

  const problem = passwordProblem(newPassword)
  if (problem) return { ok: false, status: 400, error: problem }

  const row = await prisma.user.findUnique({ where: { id: user.id } })
  if (!row || row.disabled) return { ok: false, status: 401, error: 'unauthorized' }

  const current = typeof currentPassword === 'string' ? currentPassword : ''
  const matches = current.length > 0 && current.length <= MAX_PASSWORD_LENGTH
    ? await bcrypt.compare(current, row.passwordHash)
    : false
  if (!matches || current === REFUSED_PASSWORD) {
    return { ok: false, status: 400, error: 'invalid_current_password' }
  }

  const token = await readToken(request)
  const keep = token ? hashSessionToken(token) : ''
  await prisma.$transaction([
    prisma.user.update({
      where: { id: row.id },
      data: { passwordHash: await hashPassword(newPassword as string) },
    }),
    prisma.session.deleteMany({
      where: { userId: row.id, NOT: { tokenHash: keep } },
    }),
  ])
  return { ok: true }
}

export async function revokeUserSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } })
}

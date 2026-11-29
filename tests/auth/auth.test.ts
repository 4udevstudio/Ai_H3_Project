import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

import bcrypt from 'bcryptjs'
import { NextRequest } from 'next/server'

import { PATCH as patchUser } from '../../app/api/admin/users/[id]/route'
import { GET as listUsers, POST as createUser } from '../../app/api/admin/users/route'
import { POST as changePassword } from '../../app/api/auth/change-password/route'
import { POST as login } from '../../app/api/auth/login/route'
import { POST as logout } from '../../app/api/auth/logout/route'
import { GET as me } from '../../app/api/auth/me/route'
import {
  cookieSecure,
  getCurrentUser,
  hashSessionToken,
  loginPolicyBlock,
  newSessionToken,
} from '../../lib/auth'
import {
  loginRateKey,
  loginRetryAfterSec,
  recordLoginFailure,
  resetLoginRateLimit,
} from '../../lib/login-rate-limit'
import { hashPassword, verifyPassword } from '../../lib/password'
import { prisma } from '../../lib/prisma'
import { SESSION_COOKIE } from '../../lib/session-cookie'
import { middleware } from '../../middleware'

const ADMIN_EMAIL = 'admin@reelfire.test'
const ADMIN_PASSWORD = 'admin-password-12'
const USER_EMAIL = 'user@reelfire.test'
const USER_PASSWORD = 'user-password-12'

function jsonRequest(path: string, body: unknown, cookie?: string) {
  const headers = new Headers({
    host: '127.0.0.1:3000',
    origin: 'http://127.0.0.1:3000',
    'content-type': 'application/json',
  })
  if (cookie) headers.set('cookie', `${SESSION_COOKIE}=${cookie}`)
  return new NextRequest(`http://127.0.0.1:3000${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

function authed(path: string, cookie: string, method = 'GET') {
  return new NextRequest(`http://127.0.0.1:3000${path}`, {
    method,
    headers: {
      host: '127.0.0.1:3000',
      cookie: `${SESSION_COOKIE}=${cookie}`,
    },
  })
}

async function sessionCookie(response: Response): Promise<string> {
  const setCookie = response.headers.get('set-cookie') ?? ''
  const match = setCookie.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))
  assert.ok(match?.[1], 'session cookie missing')
  return match[1]
}

before(async () => {
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
  resetLoginRateLimit()
})

after(async () => {
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
  await prisma.$disconnect()
})

test('bcryptjs verifies cost 10 and cost 12 hashes', async () => {
  const plain = 'correct horse battery'
  const cost10 = await bcrypt.hash(plain, 10)
  const cost12 = await hashPassword(plain)
  assert.match(cost10, /^\$2[ab]\$10\$/)
  assert.match(cost12, /^\$2[ab]\$12\$/)
  assert.equal(await verifyPassword(plain, cost10), true)
  assert.equal(await verifyPassword(plain, cost12), true)
  assert.equal(await verifyPassword('wrong-password', cost12), false)
})

test('login policy blocks changeme and a short production seed', () => {
  const env = process.env as Record<string, string | undefined>
  const previousNode = env.NODE_ENV
  const previousSeed = env.SEED_ADMIN_PASSWORD
  try {
    env.NODE_ENV = 'test'
    assert.equal(loginPolicyBlock('changeme'), 'default_password_blocked')
    assert.equal(loginPolicyBlock('long-enough-password'), null)
    env.NODE_ENV = 'production'
    env.SEED_ADMIN_PASSWORD = ''
    assert.equal(loginPolicyBlock('long-enough-password'), 'seed_password_unset')
    env.SEED_ADMIN_PASSWORD = 'short'
    assert.equal(loginPolicyBlock('long-enough-password'), 'seed_password_unset')
    env.SEED_ADMIN_PASSWORD = 'twelve-chars!'
    assert.equal(loginPolicyBlock('long-enough-password'), null)
    assert.equal(loginPolicyBlock('changeme'), 'default_password_blocked')
  } finally {
    env.NODE_ENV = previousNode
    env.SEED_ADMIN_PASSWORD = previousSeed
  }
})

test('login rate limit is per ip and email', () => {
  resetLoginRateLimit()
  const key = loginRateKey('203.0.113.9', 'Ada@ReelFire.test')
  const start = 1_700_000_000_000
  for (let i = 0; i < 8; i += 1) recordLoginFailure(key, start + i)
  const retry = loginRetryAfterSec(key, start + 8)
  assert.equal(typeof retry, 'number')
  assert.ok((retry ?? 0) > 0)
  assert.equal(loginRetryAfterSec(loginRateKey('203.0.113.9', 'other@reelfire.test'), start + 8), null)
  resetLoginRateLimit()
})

test('session cookie is secure behind https and plain on localhost', () => {
  const local = { headers: new Headers({ host: 'localhost:3000' }) }
  const tunnel = { headers: new Headers({ host: 'reelfire.4udevstudio.com', 'x-forwarded-proto': 'https' }) }
  assert.equal(cookieSecure(local), false)
  assert.equal(cookieSecure(tunnel), true)
  const token = newSessionToken()
  assert.equal(token.length > 32, true)
  assert.equal(hashSessionToken(token), hashSessionToken(token))
  assert.notEqual(hashSessionToken(token), token)
})

test('login success, failure, disabled account, and expiry', async () => {
  const admin = await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword(ADMIN_PASSWORD),
      role: 'ADMIN',
      name: 'Admin',
    },
  })
  const disabled = await prisma.user.create({
    data: {
      email: 'disabled@reelfire.test',
      passwordHash: await hashPassword(USER_PASSWORD),
      role: 'USER',
      disabled: true,
    },
  })

  const bad = await login(jsonRequest('/api/auth/login', { email: ADMIN_EMAIL, password: 'not-the-password' }))
  assert.equal(bad.status, 401)
  assert.deepEqual(await bad.json(), { error: 'invalid_credentials' })

  const blocked = await login(jsonRequest('/api/auth/login', { email: disabled.email, password: 'changeme' }))
  assert.equal(blocked.status, 403)
  assert.deepEqual(await blocked.json(), { error: 'default_password_blocked' })

  const off = await login(jsonRequest('/api/auth/login', { email: disabled.email, password: USER_PASSWORD }))
  assert.equal(off.status, 403)
  assert.deepEqual(await off.json(), { error: 'account_disabled' })

  const ok = await login(jsonRequest('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }))
  assert.equal(ok.status, 200)
  const body = await ok.json()
  assert.equal(body.user.email, ADMIN_EMAIL)
  assert.equal(body.user.role, 'ADMIN')
  const token = await sessionCookie(ok)

  const who = await me(authed('/api/auth/me', token))
  assert.equal(who.status, 200)
  assert.equal((await who.json()).user.id, admin.id)

  await prisma.session.updateMany({
    where: { userId: admin.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  })
  const expired = await me(authed('/api/auth/me', token))
  assert.equal(expired.status, 401)
  assert.equal(await prisma.session.count({ where: { userId: admin.id } }), 0)

  await prisma.user.delete({ where: { id: disabled.id } })
  await prisma.user.delete({ where: { id: admin.id } })
  resetLoginRateLimit()
})

test('eight bad passwords then 429', async () => {
  await prisma.user.create({
    data: {
      email: USER_EMAIL,
      passwordHash: await hashPassword(USER_PASSWORD),
      role: 'USER',
    },
  })
  resetLoginRateLimit()
  for (let i = 0; i < 8; i += 1) {
    const response = await login(jsonRequest('/api/auth/login', { email: USER_EMAIL, password: `bad-${i}` }))
    assert.equal(response.status, 401)
  }
  const limited = await login(jsonRequest('/api/auth/login', { email: USER_EMAIL, password: USER_PASSWORD }))
  assert.equal(limited.status, 429)
  const body = await limited.json()
  assert.equal(body.error, 'too_many_attempts')
  assert.equal(typeof body.retry_after_sec, 'number')
  await prisma.user.delete({ where: { email: USER_EMAIL } })
  resetLoginRateLimit()
})

test('admin users, self-demote refusal, disable ends sessions', async () => {
  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash: await hashPassword(ADMIN_PASSWORD),
      role: 'ADMIN',
    },
  })
  const loggedIn = await login(jsonRequest('/api/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }))
  const adminCookie = await sessionCookie(loggedIn)
  const admin = await getCurrentUser(authed('/api/auth/me', adminCookie))
  assert.ok(admin)

  const created = await createUser(
    jsonRequest(
      '/api/admin/users',
      { email: USER_EMAIL, name: 'Editor', password: USER_PASSWORD, role: 'USER' },
      adminCookie
    )
  )
  assert.equal(created.status, 201)
  const member = (await created.json()).user
  assert.equal(member.role, 'USER')

  const duplicate = await createUser(
    jsonRequest('/api/admin/users', { email: USER_EMAIL, password: USER_PASSWORD, role: 'USER' }, adminCookie)
  )
  assert.equal(duplicate.status, 409)

  const listed = await listUsers(authed('/api/admin/users', adminCookie))
  assert.equal(listed.status, 200)
  assert.equal((await listed.json()).users.length, 2)

  const demote = await patchUser(jsonRequest(`/api/admin/users/${admin.id}`, { role: 'USER' }, adminCookie), {
    params: Promise.resolve({ id: admin.id }),
  })
  assert.equal(demote.status, 400)

  const memberLogin = await login(jsonRequest('/api/auth/login', { email: USER_EMAIL, password: USER_PASSWORD }))
  const memberCookie = await sessionCookie(memberLogin)
  const forbidden = await listUsers(authed('/api/admin/users', memberCookie))
  assert.equal(forbidden.status, 403)
  const disabled = await patchUser(jsonRequest(`/api/admin/users/${member.id}`, { disabled: true }, adminCookie), {
    params: Promise.resolve({ id: member.id }),
  })
  assert.equal(disabled.status, 200)
  const afterDisable = await me(authed('/api/auth/me', memberCookie))
  assert.equal(afterDisable.status, 401)

  const asUser = await listUsers(authed('/api/admin/users', memberCookie))
  assert.equal(asUser.status, 401)

  const changed = await changePassword(
    jsonRequest(
      '/api/auth/change-password',
      { current_password: ADMIN_PASSWORD, new_password: 'short' },
      adminCookie
    )
  )
  assert.equal(changed.status, 400)
  const rotated = await changePassword(
    jsonRequest(
      '/api/auth/change-password',
      { current_password: ADMIN_PASSWORD, new_password: 'rotated-password' },
      adminCookie
    )
  )
  assert.equal(rotated.status, 204)

  const gone = await logout(jsonRequest('/api/auth/logout', {}, adminCookie))
  assert.equal(gone.status, 204)
  assert.equal((await me(authed('/api/auth/me', adminCookie))).status, 401)

  await prisma.user.deleteMany()
})

test('middleware redirects pages, rejects anonymous API, and blocks cross-origin writes', () => {
  const page = middleware(new NextRequest('http://127.0.0.1:3000/studio?tab=1', { headers: { host: '127.0.0.1:3000' } }))
  assert.equal(page.status, 307)
  const location = page.headers.get('location') ?? ''
  assert.match(location, /\/login\?next=/)
  assert.match(location, /studio/)

  const api = middleware(new NextRequest('http://127.0.0.1:3000/api/auth/me', { headers: { host: '127.0.0.1:3000' } }))
  assert.equal(api.status, 401)

  const loginPage = middleware(new NextRequest('http://127.0.0.1:3000/login', { headers: { host: '127.0.0.1:3000' } }))
  assert.equal(loginPage.headers.get('location'), null)

  const cross = middleware(
    new NextRequest('http://127.0.0.1:3000/api/auth/login', {
      method: 'POST',
      headers: { host: '127.0.0.1:3000', origin: 'https://evil.example' },
    })
  )
  assert.equal(cross.status, 403)

  const forwarded = middleware(
    new NextRequest('https://reelfire.4udevstudio.com/api/auth/login', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        'x-forwarded-host': 'reelfire.4udevstudio.com',
        origin: 'https://reelfire.4udevstudio.com',
      },
    })
  )
  assert.notEqual(forwarded.status, 403)

  const present = middleware(
    new NextRequest('http://127.0.0.1:3000/studio', {
      headers: { host: '127.0.0.1:3000', cookie: `${SESSION_COOKIE}=present` },
    })
  )
  assert.equal(present.status, 200)
})

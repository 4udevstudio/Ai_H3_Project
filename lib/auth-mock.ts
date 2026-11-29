/**
 * Off unless NEXT_PUBLIC_AUTH_MOCK=1.
 * admin@studio.local / studio-admin
 * editor@studio.local / studio-user
 * guest@studio.local / studio-guest (disabled)
 * locked@studio.local → 429
 */

import {
  AuthRequestError,
  type AdminUser,
  type AuthUser,
  type CreateUserInput,
  type Role,
  type UpdateUserInput,
  adminErrorCopy,
  changePasswordErrorCopy,
  isRole,
  loginErrorCopy,
} from '@/lib/auth-types'

interface MockRecord {
  id: string
  email: string
  name: string | null
  role: Role
  is_active: boolean
  password: string
  created_at: string
  last_login_at: string | null
}

interface MockStore {
  users: MockRecord[]
  sessionUserId: string | null
}

const STORAGE_KEY = 'reelfire-auth-mock-v1'

function seedUsers(): MockRecord[] {
  return [
    {
      id: 'usr_admin',
      email: 'admin@studio.local',
      name: 'มินตรา แอดมิน',
      role: 'ADMIN',
      is_active: true,
      password: 'studio-admin',
      created_at: '2026-01-12T02:30:00.000Z',
      last_login_at: '2026-11-26T07:05:00.000Z',
    },
    {
      id: 'usr_editor',
      email: 'editor@studio.local',
      name: 'ภาคิน ผู้ตัดต่อ',
      role: 'USER',
      is_active: true,
      password: 'studio-user',
      created_at: '2026-03-02T04:15:00.000Z',
      last_login_at: '2026-11-20T01:40:00.000Z',
    },
    {
      id: 'usr_guest',
      email: 'guest@studio.local',
      name: 'แขกรับเชิญ',
      role: 'USER',
      is_active: false,
      password: 'studio-guest',
      created_at: '2026-06-18T11:00:00.000Z',
      last_login_at: null,
    },
  ]
}

function readStore(): MockStore {
  if (typeof window === 'undefined') return { users: seedUsers(), sessionUserId: null }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const initial = { users: seedUsers(), sessionUserId: null }
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(initial))
      return initial
    }
    const parsed = JSON.parse(raw) as MockStore
    if (!Array.isArray(parsed.users)) throw new Error('bad store')
    return parsed
  } catch {
    const initial = { users: seedUsers(), sessionUserId: null }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(initial))
    return initial
  }
}

function writeStore(store: MockStore) {
  if (typeof window === 'undefined') return
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(store))
}

function toAuthUser(user: MockRecord): AuthUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role }
}

function toAdminUser(user: MockRecord): AdminUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    is_active: user.is_active,
    created_at: user.created_at,
    last_login_at: user.last_login_at,
  }
}

function fail(status: number, code: string, message: string, retryAfterSec?: number): never {
  throw new AuthRequestError(status, code, message, retryAfterSec)
}

export function mockLogin(email: string, password: string): AuthUser {
  const normalized = email.trim().toLowerCase()
  if (normalized === 'locked@studio.local') {
    fail(429, 'too_many_attempts', loginErrorCopy('too_many_attempts').title, 42)
  }
  const store = readStore()
  const user = store.users.find((item) => item.email.toLowerCase() === normalized)
  if (!user || user.password !== password) {
    fail(401, 'invalid_credentials', loginErrorCopy('invalid_credentials').title)
  }
  if (!user.is_active) fail(403, 'account_disabled', loginErrorCopy('account_disabled').title)
  user.last_login_at = new Date().toISOString()
  store.sessionUserId = user.id
  writeStore(store)
  return toAuthUser(user)
}

export function mockLogout() {
  const store = readStore()
  store.sessionUserId = null
  writeStore(store)
}

export function mockMe(): AuthUser | null {
  const store = readStore()
  const user = store.users.find((item) => item.id === store.sessionUserId)
  if (!user || !user.is_active) return null
  return toAuthUser(user)
}

export function mockChangePassword(currentPassword: string, newPassword: string) {
  const store = readStore()
  const user = store.users.find((item) => item.id === store.sessionUserId)
  if (!user) fail(401, 'unauthorized', 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
  if (newPassword.length < 8 || newPassword === 'changeme') {
    fail(400, 'password_too_short', changePasswordErrorCopy('password_too_short'))
  }
  if (user.password !== currentPassword) {
    fail(400, 'invalid_current_password', changePasswordErrorCopy('invalid_current_password'))
  }
  user.password = newPassword
  writeStore(store)
}

export function mockListUsers(): AdminUser[] {
  const store = readStore()
  const session = store.users.find((item) => item.id === store.sessionUserId)
  if (!session) fail(401, 'unauthorized', 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
  if (session.role !== 'ADMIN') fail(403, 'forbidden', adminErrorCopy(403, 'forbidden'))
  return store.users.map(toAdminUser)
}

export function mockCreateUser(input: CreateUserInput): AdminUser {
  const store = readStore()
  const session = store.users.find((item) => item.id === store.sessionUserId)
  if (!session) fail(401, 'unauthorized', 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
  if (session.role !== 'ADMIN') fail(403, 'forbidden', adminErrorCopy(403, 'forbidden'))
  const email = input.email.trim().toLowerCase()
  if (store.users.some((item) => item.email.toLowerCase() === email)) {
    fail(409, 'email_taken', adminErrorCopy(409, 'email_taken'))
  }
  if (!isRole(input.role)) fail(400, 'invalid_role', 'invalid_role')
  if (input.password.length < 8 || input.password === 'changeme') {
    fail(400, 'password_too_short', changePasswordErrorCopy('password_too_short'))
  }
  const created: MockRecord = {
    id: `usr_${Math.random().toString(36).slice(2, 10)}`,
    email,
    name: input.name?.trim() ? input.name.trim() : null,
    role: input.role,
    is_active: true,
    password: input.password,
    created_at: new Date().toISOString(),
    last_login_at: null,
  }
  store.users.unshift(created)
  writeStore(store)
  return toAdminUser(created)
}

export function mockUpdateUser(id: string, patch: UpdateUserInput): AdminUser {
  const store = readStore()
  const session = store.users.find((item) => item.id === store.sessionUserId)
  if (!session) fail(401, 'unauthorized', 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
  if (session.role !== 'ADMIN') fail(403, 'forbidden', adminErrorCopy(403, 'forbidden'))
  const user = store.users.find((item) => item.id === id)
  if (!user) fail(404, 'not_found', 'ไม่พบบัญชีนี้')
  const demotesSelf = patch.role !== undefined && patch.role !== 'ADMIN' && session.id === user.id
  const disablesSelf = patch.is_active === false && session.id === user.id
  if (demotesSelf || disablesSelf) {
    fail(400, 'cannot_change_own_access', adminErrorCopy(400, 'cannot_change_own_access'))
  }
  if (patch.password !== undefined && (patch.password.length < 8 || patch.password === 'changeme')) {
    fail(400, 'password_too_short', changePasswordErrorCopy('password_too_short'))
  }
  if (patch.name !== undefined) user.name = patch.name.trim() ? patch.name.trim() : null
  if (patch.role !== undefined && isRole(patch.role)) user.role = patch.role
  if (patch.is_active !== undefined) user.is_active = patch.is_active
  if (patch.password !== undefined) user.password = patch.password
  writeStore(store)
  return toAdminUser(user)
}

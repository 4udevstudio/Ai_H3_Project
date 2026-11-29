/**
 * Typed client for the cookie-based Next.js auth API.
 * The session cookie is `h3_session` (httpOnly). This module never reads it.
 * The browser sends it automatically; identity comes from GET /api/auth/me.
 * Route handlers, middleware, and the FastAPI proxy live on feature/auth-tunnel.
 */

import { apiFetch } from '@/lib/api-client'
import {
  AuthRequestError,
  type AdminUser,
  type AuthUser,
  type CreateUserInput,
  type UpdateUserInput,
  adminErrorCopy,
  changePasswordErrorCopy,
  isRole,
  loginErrorCopy,
} from '@/lib/auth-types'

const useMock = process.env.NEXT_PUBLIC_AUTH_MOCK === '1'

async function mockApi() {
  return import('@/lib/auth-mock')
}

async function readError(response: Response): Promise<{ error: string; retryAfterSec?: number }> {
  try {
    const data = (await response.json()) as { error?: unknown; retry_after_sec?: unknown }
    return {
      error: typeof data.error === 'string' && data.error ? data.error : 'request_failed',
      retryAfterSec:
        typeof data.retry_after_sec === 'number' && Number.isFinite(data.retry_after_sec)
          ? data.retry_after_sec
          : undefined,
    }
  } catch {
    return { error: 'request_failed' }
  }
}

function normalizeUser(value: unknown): AuthUser {
  if (!value || typeof value !== 'object') {
    throw new AuthRequestError(500, 'invalid_response', 'ข้อมูลผู้ใช้ไม่ถูกต้อง')
  }
  const user = value as Partial<AuthUser>
  if (typeof user.id !== 'string' || typeof user.email !== 'string' || !isRole(user.role)) {
    throw new AuthRequestError(500, 'invalid_response', 'ข้อมูลผู้ใช้ไม่ถูกต้อง')
  }
  return {
    id: user.id,
    email: user.email,
    name: typeof user.name === 'string' && user.name.trim() ? user.name : null,
    role: user.role,
  }
}

function normalizeAdminUser(value: unknown): AdminUser {
  const base = normalizeUser(value)
  const row = value as Partial<AdminUser>
  return {
    ...base,
    is_active: row.is_active !== false,
    created_at: typeof row.created_at === 'string' ? row.created_at : '',
    last_login_at: typeof row.last_login_at === 'string' ? row.last_login_at : null,
  }
}

export async function login(email: string, password: string): Promise<AuthUser> {
  if (useMock) return (await mockApi()).mockLogin(email, password)

  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
    body: JSON.stringify({ email, password }),
  })

  if (response.ok) {
    const data = (await response.json()) as { user?: unknown }
    return normalizeUser(data.user)
  }

  const err = await readError(response)
  throw new AuthRequestError(response.status, err.error, loginErrorCopy(err.error).title, err.retryAfterSec)
}

export async function logout(): Promise<void> {
  if (useMock) {
    ;(await mockApi()).mockLogout()
    return
  }
  const response = await apiFetch('/api/auth/logout', { method: 'POST' })
  if (response.status === 204 || response.ok) return
  const err = await readError(response)
  throw new AuthRequestError(response.status, err.error, 'ออกจากระบบไม่สำเร็จ')
}

export async function me(): Promise<AuthUser | null> {
  if (useMock) return (await mockApi()).mockMe()
  const response = await apiFetch('/api/auth/me')
  if (!response.ok) return null
  const data = (await response.json()) as { user?: unknown }
  return normalizeUser(data.user)
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  if (useMock) {
    ;(await mockApi()).mockChangePassword(currentPassword, newPassword)
    return
  }
  const response = await apiFetch('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  })
  if (response.status === 204 || response.ok) return
  const err = await readError(response)
  throw new AuthRequestError(response.status, err.error, changePasswordErrorCopy(err.error))
}

export async function listUsers(): Promise<AdminUser[]> {
  if (useMock) return (await mockApi()).mockListUsers()
  const response = await apiFetch('/api/admin/users')
  if (!response.ok) {
    const err = await readError(response)
    throw new AuthRequestError(response.status, err.error, adminErrorCopy(response.status, err.error))
  }
  const data = (await response.json()) as { users?: unknown }
  if (!Array.isArray(data.users)) return []
  return data.users.map((user) => normalizeAdminUser(user))
}

export async function createUser(input: CreateUserInput): Promise<AdminUser> {
  if (useMock) return (await mockApi()).mockCreateUser(input)
  const response = await apiFetch('/api/admin/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (response.status === 201 || response.ok) {
    const data = (await response.json()) as { user?: unknown }
    return normalizeAdminUser(data.user)
  }
  const err = await readError(response)
  throw new AuthRequestError(response.status, err.error, adminErrorCopy(response.status, err.error))
}

export async function updateUser(id: string, patch: UpdateUserInput): Promise<AdminUser> {
  if (useMock) return (await mockApi()).mockUpdateUser(id, patch)
  const response = await apiFetch(`/api/admin/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  if (!response.ok) {
    const err = await readError(response)
    throw new AuthRequestError(response.status, err.error, adminErrorCopy(response.status, err.error))
  }
  const data = (await response.json()) as { user?: unknown }
  return normalizeAdminUser(data.user)
}

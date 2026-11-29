import { prisma } from '@/lib/prisma'

import {
  hashPassword,
  isRole,
  normalizeEmail,
  passwordProblem,
  revokeUserSessions,
  toAdminJson,
  type AdminUserJson,
  type SessionUser,
} from '@/lib/auth'

type AdminResult =
  | { ok: true; user: AdminUserJson }
  | { ok: false; status: number; error: string }

function readName(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') return undefined
  const name = value.trim()
  if (!name) return null
  return name.slice(0, 120)
}

export async function listAdminUsers(): Promise<AdminUserJson[]> {
  const rows = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } })
  return rows.map(toAdminJson)
}

export async function createAdminUser(input: unknown): Promise<AdminResult> {
  const body = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const email = normalizeEmail(body.email)
  if (!email) return { ok: false, status: 400, error: 'invalid_email' }
  const problem = passwordProblem(body.password)
  if (problem) return { ok: false, status: 400, error: problem }
  const role = body.role === undefined ? 'USER' : body.role
  if (!isRole(role)) return { ok: false, status: 400, error: 'invalid_role' }
  const name = readName(body.name)

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) return { ok: false, status: 409, error: 'email_exists' }

  const created = await prisma.user.create({
    data: {
      email,
      passwordHash: await hashPassword(body.password as string),
      name: name ?? null,
      role,
      disabled: false,
    },
  })
  return { ok: true, user: toAdminJson(created) }
}

function readActive(body: Record<string, unknown>): boolean | undefined {
  if ('is_active' in body) {
    if (typeof body.is_active !== 'boolean') return undefined
    return body.is_active
  }
  if ('disabled' in body) {
    if (typeof body.disabled !== 'boolean') return undefined
    return !body.disabled
  }
  return undefined
}

export async function updateAdminUser(
  actor: SessionUser,
  id: string,
  input: unknown
): Promise<AdminResult> {
  const body = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const target = await prisma.user.findUnique({ where: { id } })
  if (!target) return { ok: false, status: 404, error: 'user_not_found' }

  const data: { name?: string | null; role?: string; disabled?: boolean; passwordHash?: string } = {}

  if ('name' in body) {
    const name = readName(body.name)
    if (name === undefined && body.name !== null) return { ok: false, status: 400, error: 'invalid_name' }
    data.name = name ?? null
  }

  if ('role' in body) {
    if (!isRole(body.role)) return { ok: false, status: 400, error: 'invalid_role' }
    if (actor.id === target.id && actor.role === 'ADMIN' && body.role !== 'ADMIN') {
      return { ok: false, status: 400, error: 'cannot_demote_self' }
    }
    data.role = body.role
  }

  const nextPassword = 'password' in body ? body.password : body.new_password
  if ('password' in body || 'new_password' in body) {
    const problem = passwordProblem(nextPassword)
    if (problem) return { ok: false, status: 400, error: problem }
    data.passwordHash = await hashPassword(nextPassword as string)
  }

  if ('is_active' in body || 'disabled' in body) {
    const active = readActive(body)
    if (active === undefined) return { ok: false, status: 400, error: 'invalid_is_active' }
    if (actor.id === target.id && actor.role === 'ADMIN' && !active) {
      return { ok: false, status: 400, error: 'cannot_disable_self' }
    }
    data.disabled = !active
  }

  if (Object.keys(data).length === 0) return { ok: true, user: toAdminJson(target) }

  const updated = await prisma.user.update({ where: { id: target.id }, data })
  if (data.disabled === true || data.passwordHash) {
    await revokeUserSessions(target.id)
  }
  return { ok: true, user: toAdminJson(updated) }
}

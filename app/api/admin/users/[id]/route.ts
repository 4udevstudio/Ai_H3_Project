import { NextRequest, NextResponse } from 'next/server'

import { AuthError, deleteUserSessions, requireAdmin } from '@/lib/auth'
import { hashPassword } from '@/lib/password'
import { prisma } from '@/lib/prisma'

function adminJson(user: {
  id: string
  email: string
  name: string | null
  role: string
  disabled: boolean
  createdAt: Date
  lastLoginAt: Date | null
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role === 'ADMIN' ? 'ADMIN' : 'USER',
    is_active: !user.disabled,
    created_at: user.createdAt.toISOString(),
    last_login_at: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  }
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let actor
  try {
    actor = await requireAdmin(request)
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.code }, { status: error.status })
    throw error
  }
  const { id } = await ctx.params
  const target = await prisma.user.findUnique({ where: { id } })
  if (!target) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  let body: { name?: unknown; role?: unknown; disabled?: unknown; is_active?: unknown; password?: unknown }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  }

  const data: { name?: string | null; role?: string; disabled?: boolean; passwordHash?: string } = {}
  if ('name' in body) data.name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : null
  if ('role' in body) {
    if (body.role !== 'ADMIN' && body.role !== 'USER') {
      return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
    }
    if (actor.id === target.id && body.role !== 'ADMIN') {
      return NextResponse.json({ error: 'cannot_change_self' }, { status: 400 })
    }
    data.role = body.role
  }
  if ('is_active' in body || 'disabled' in body) {
    const active = 'is_active' in body ? body.is_active : typeof body.disabled === 'boolean' ? !body.disabled : undefined
    if (typeof active !== 'boolean') return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
    if (actor.id === target.id && !active) {
      return NextResponse.json({ error: 'cannot_change_self' }, { status: 400 })
    }
    data.disabled = !active
  }
  if ('password' in body) {
    if (typeof body.password !== 'string' || body.password.length < 8 || body.password === 'changeme') {
      return NextResponse.json({ error: 'password_too_short' }, { status: 400 })
    }
    data.passwordHash = await hashPassword(body.password)
  }
  const updated = await prisma.user.update({ where: { id }, data })
  if (updated.disabled) await deleteUserSessions(updated.id)
  return NextResponse.json({ user: adminJson(updated) })
}

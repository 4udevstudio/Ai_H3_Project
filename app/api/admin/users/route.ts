import { NextRequest, NextResponse } from 'next/server'

import { AuthError, normalizeEmail, requireAdmin } from '@/lib/auth'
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

function denied(error: unknown) {
  if (error instanceof AuthError) return NextResponse.json({ error: error.code }, { status: error.status })
  throw error
}

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request)
  } catch (error) {
    return denied(error)
  }
  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } })
  return NextResponse.json({ users: users.map(adminJson) })
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin(request)
  } catch (error) {
    return denied(error)
  }
  let body: { email?: unknown; name?: unknown; password?: unknown; role?: unknown }
  try {
    body = (await request.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  }
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const role = body.role === 'ADMIN' ? 'ADMIN' : body.role === 'USER' ? 'USER' : ''
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : null
  if (!email.includes('@') || password.length < 8 || password === 'changeme' || !role) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 })
  }
  if (await prisma.user.findUnique({ where: { email } })) {
    return NextResponse.json({ error: 'email_taken' }, { status: 409 })
  }
  const created = await prisma.user.create({
    data: { email, name, role, passwordHash: await hashPassword(password) },
  })
  return NextResponse.json({ user: adminJson(created) }, { status: 201 })
}

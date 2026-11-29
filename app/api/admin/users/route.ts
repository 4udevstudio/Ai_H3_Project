import { NextRequest, NextResponse } from 'next/server'

import { createAdminUser, listAdminUsers } from '@/lib/admin-users'
import { getCurrentUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function requireAdmin(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) }
  if (user.role !== 'ADMIN') return { error: NextResponse.json({ error: 'admin_only' }, { status: 403 }) }
  return { user }
}

export async function GET(request: NextRequest) {
  const gate = await requireAdmin(request)
  if (gate.error) return gate.error
  return NextResponse.json({ users: await listAdminUsers() })
}

export async function POST(request: NextRequest) {
  const gate = await requireAdmin(request)
  if (gate.error) return gate.error
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid_email' }, { status: 400 })
  }
  const result = await createAdminUser(body)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ user: result.user }, { status: 201 })
}

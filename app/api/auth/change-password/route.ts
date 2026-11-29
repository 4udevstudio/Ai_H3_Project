import { NextRequest, NextResponse } from 'next/server'

import { getCurrentUser, verifyPassword } from '@/lib/auth'
import { hashPassword } from '@/lib/password'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })

  let body: { current_password?: unknown; new_password?: unknown }
  try {
    body = (await request.json()) as { current_password?: unknown; new_password?: unknown }
  } catch {
    return NextResponse.json({ error: 'invalid_password' }, { status: 400 })
  }

  const next = typeof body.new_password === 'string' ? body.new_password : ''
  const current = typeof body.current_password === 'string' ? body.current_password : ''
  if (next.length < 8 || next === 'changeme') {
    return NextResponse.json({ error: 'password_too_short' }, { status: 400 })
  }

  const row = await prisma.user.findUnique({ where: { id: user.id } })
  if (!row || !(await verifyPassword(current, row.passwordHash))) {
    return NextResponse.json({ error: 'invalid_password' }, { status: 400 })
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } })
  return new NextResponse(null, { status: 204 })
}

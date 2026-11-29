import { NextRequest, NextResponse } from 'next/server'

import { changePassword } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'invalid_current_password' }, { status: 400 })
  }
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const result = await changePassword(request, record.current_password, record.new_password)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return new NextResponse(null, { status: 204 })
}

import { NextRequest, NextResponse } from 'next/server'

import { getCurrentUser, toPublicUser } from '@/lib/auth'

export async function GET(request: NextRequest) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 })
  return NextResponse.json({ user: toPublicUser(user) })
}

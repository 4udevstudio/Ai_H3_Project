import { NextRequest, NextResponse } from 'next/server'

import { AuthError, requireUser } from '@/lib/auth'
import { computeBaseUrl, withBackendHeaders } from '@/lib/backend-server'

const FORWARD = ['content-type', 'accept', 'range']
const RESPONSE = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control']

async function proxy(request: NextRequest, path: string[]) {
  let user
  try {
    user = await requireUser(request)
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.code }, { status: error.status })
    throw error
  }
  const target = new URL(
    `${computeBaseUrl()}/${path.map((part) => encodeURIComponent(part)).join('/')}${request.nextUrl.search}`
  )
  const headers = new Headers()
  for (const name of FORWARD) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }
  let authed
  try {
    authed = withBackendHeaders({ headers }, user)
  } catch {
    return NextResponse.json({ error: 'internal_api_secret_unset' }, { status: 503 })
  }
  const method = request.method.toUpperCase()
  const init: RequestInit & { duplex?: 'half' } = {
    method,
    headers: authed.headers,
    redirect: 'manual',
    cache: 'no-store',
  }
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = request.body
    init.duplex = 'half'
  }
  let upstream: Response
  try {
    upstream = await fetch(target, init)
  } catch {
    return NextResponse.json({ error: 'backend_unreachable' }, { status: 503 })
  }
  const out = new Headers()
  for (const name of RESPONSE) {
    const value = upstream.headers.get(name)
    if (value) out.set(name, value)
  }
  return new NextResponse(upstream.body, { status: upstream.status, headers: out })
}

type Context = { params: Promise<{ path: string[] }> }

async function handle(request: NextRequest, ctx: Context) {
  return proxy(request, (await ctx.params).path)
}

export const GET = handle
export const HEAD = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle

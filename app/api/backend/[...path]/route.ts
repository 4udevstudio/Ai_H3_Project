import { NextRequest, NextResponse } from 'next/server'

import { AuthError, requireUser } from '@/lib/auth'
import { classifyProxyPath, isUnsafeProxyPath, normalizeProxyPath } from '@/lib/backend-proxy'
import { computeBaseUrl, withBackendHeaders } from '@/lib/backend-server'

const FORWARD = ['content-type', 'content-length', 'accept', 'accept-language', 'range']
const RESPONSE = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'content-disposition',
  'cache-control',
  'etag',
  'last-modified',
]

async function proxy(request: NextRequest, path: string[]) {
  let user
  try {
    user = await requireUser(request)
  } catch (error) {
    if (error instanceof AuthError) return NextResponse.json({ error: error.code }, { status: error.status })
    throw error
  }
  const raw = `/${path.join('/')}`
  if (path.some((part) => isUnsafeProxyPath(part)) || isUnsafeProxyPath(raw)) {
    return NextResponse.json({ error: 'invalid_path' }, { status: 400 })
  }
  const pathname = normalizeProxyPath(path)
  const decision = classifyProxyPath(request.method, pathname)
  if (decision === 'deny') return NextResponse.json({ error: 'not_found' }, { status: 404 })
  if (decision === 'admin' && user.role !== 'ADMIN') {
    return NextResponse.json({ error: 'admin_only' }, { status: 403 })
  }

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

  const encoded = `/${path.map((part) => encodeURIComponent(part)).join('/')}`
  const target = `${computeBaseUrl()}${encoded}${request.nextUrl.search}`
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

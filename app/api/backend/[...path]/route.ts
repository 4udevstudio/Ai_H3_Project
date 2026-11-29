import { NextRequest, NextResponse } from 'next/server'

import { getCurrentUser } from '@/lib/auth'
import { classifyProxyPath, isUnsafeProxyPath, normalizeProxyPath } from '@/lib/backend-proxy'
import { internalBaseUrl, requireInternalSecret } from '@/lib/backend-server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const HOP_REQUEST = ['content-type', 'content-length', 'range', 'accept', 'accept-language']
const HOP_RESPONSE = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'content-disposition',
  'cache-control',
  'etag',
  'last-modified',
]

type Context = { params: Promise<{ path: string[] }> }

async function proxy(request: NextRequest, ctx: Context) {
  const user = await getCurrentUser(request)
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const { path } = await ctx.params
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

  let secret: string
  try {
    secret = requireInternalSecret()
  } catch (error) {
    return NextResponse.json(
      { error: 'backend_not_configured', detail: error instanceof Error ? error.message : 'missing secret' },
      { status: 500 }
    )
  }

  const headers = new Headers()
  for (const name of HOP_REQUEST) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }
  headers.set('X-Internal-Secret', secret)
  headers.set('X-User-Id', user.id)
  headers.set('X-User-Role', user.role)

  const target = `${internalBaseUrl()}${pathname}${request.nextUrl.search}`
  const method = request.method.toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'
  try {
    const upstream = await fetch(target, {
      method,
      headers,
      body: hasBody ? request.body : undefined,
      duplex: hasBody ? 'half' : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal: request.signal,
    } as RequestInit)

    const responseHeaders = new Headers()
    for (const name of HOP_RESPONSE) {
      const value = upstream.headers.get(name)
      if (value) responseHeaders.set(name, value)
    }
    return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders })
  } catch {
    return NextResponse.json({ error: 'backend_unreachable' }, { status: 502 })
  }
}

export const GET = proxy
export const POST = proxy
export const PUT = proxy
export const PATCH = proxy
export const DELETE = proxy
export const HEAD = proxy
export const OPTIONS = proxy

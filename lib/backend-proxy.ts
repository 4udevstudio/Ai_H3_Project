/**
 * Path policy for the authenticated FastAPI proxy at /api/backend/*.
 * The browser never receives the internal secret. Docs and path traversal are refused.
 */

const BLOCKED = ['/docs', '/redoc', '/openapi.json']

export type ProxyDecision = 'allow' | 'deny' | 'admin'

export function normalizeProxyPath(parts: string[]): string {
  const joined = `/${parts.map((part) => part.trim()).filter(Boolean).join('/')}`
  return joined.replace(/\/{2,}/g, '/')
}

export function isUnsafeProxyPath(raw: string): boolean {
  const value = raw.toLowerCase()
  if (
    value.includes('..') ||
    value.includes('\\') ||
    value.includes('%2e') ||
    value.includes('%2f') ||
    value.includes('%5c') ||
    value.includes('\0')
  ) {
    return true
  }
  try {
    const once = decodeURIComponent(raw)
    if (once.includes('..') || once.includes('\\') || once.includes('\0') || once.includes('//')) return true
  } catch {
    return true
  }
  return false
}

function bare(pathname: string): string {
  if (!pathname.startsWith('/')) pathname = `/${pathname}`
  const noQuery = pathname.split('?')[0] ?? pathname
  if (noQuery.length > 1 && noQuery.endsWith('/')) return noQuery.slice(0, -1)
  return noQuery || '/'
}

export function isBlockedProxyPath(pathname: string): boolean {
  const path = bare(pathname)
  return BLOCKED.some((blocked) => path === blocked || path.startsWith(`${blocked}/`))
}

export function requiresAdminProxy(method: string, pathname: string): boolean {
  if (method.toUpperCase() !== 'POST') return false
  const path = bare(pathname)
  return path === '/api/system/connection' || path === '/api/system/connection/test'
}

export function classifyProxyPath(method: string, pathname: string): ProxyDecision {
  if (isUnsafeProxyPath(pathname) || isBlockedProxyPath(pathname)) return 'deny'
  if (requiresAdminProxy(method, pathname)) return 'admin'
  return 'allow'
}

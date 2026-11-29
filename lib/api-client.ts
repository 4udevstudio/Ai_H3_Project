/**
 * Same-origin fetch for /api/*.
 * Middleware redirects pages to /login?next=<path> and returns 401 JSON for /api.
 * This wrapper does the same for a 401 from any /api call except POST /api/auth/login.
 * 429 { error: "job_limit", limit, active } throws JobLimitError.
 */

import { safeNextPath } from '@/lib/safe-next'

export class JobLimitError extends Error {
  readonly error = 'job_limit' as const
  readonly limit: number
  readonly active: number

  constructor(limit: number, active: number) {
    super(`คุณมีงานที่กำลังทำอยู่ ${active}/${limit} งาน กรุณารอให้เสร็จก่อน`)
    this.name = 'JobLimitError'
    this.limit = limit
    this.active = active
  }
}

export class SessionExpiredError extends Error {
  constructor() {
    super('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')
    this.name = 'SessionExpiredError'
  }
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function pathnameOf(url: string): string {
  try {
    return new URL(url, 'http://localhost').pathname
  } catch {
    return url
  }
}

function isJobLimit(value: unknown): value is { error: 'job_limit'; limit: number; active: number } {
  if (!value || typeof value !== 'object') return false
  const body = value as { error?: unknown; limit?: unknown; active?: unknown }
  return body.error === 'job_limit' && typeof body.limit === 'number' && typeof body.active === 'number'
}

function redirectToLogin(): void {
  if (typeof window === 'undefined') return
  if (window.location.pathname.startsWith('/login')) return

  const next = safeNextPath(`${window.location.pathname}${window.location.search}`)
  const href = `/login?next=${encodeURIComponent(next)}`
  window.dispatchEvent(new CustomEvent('h3-login-required', { detail: next }))
  // Full navigation so the redirect works even when the studio shell listener is absent.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(href)
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const response = await fetch(input, {
    cache: 'no-store',
    ...init,
    credentials: 'same-origin',
  })

  const url = requestUrl(input)
  const pathname = pathnameOf(url)

  if (response.status === 429) {
    const data = (await response.clone().json().catch(() => null)) as unknown
    if (isJobLimit(data)) throw new JobLimitError(data.limit, data.active)
  }

  if (response.status === 401 && pathname.startsWith('/api/') && pathname !== '/api/auth/login') {
    redirectToLogin()
    throw new SessionExpiredError()
  }

  return response
}

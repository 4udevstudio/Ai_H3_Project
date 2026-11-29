/**
 * Cookie presence and same-origin checks for the edge gate.
 * This file must not import Prisma. Real sessions are validated in route handlers.
 */

export const SESSION_COOKIE = 'reelfire_session'

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function isMutatingMethod(method: string): boolean {
  return MUTATING.has(method.toUpperCase())
}

function headerHost(value: string | null): string | null {
  if (!value) return null
  const first = value.split(',')[0]?.trim().toLowerCase()
  return first || null
}

function originOf(value: string | null): string | null {
  if (!value) return null
  try {
    return new URL(value).host.toLowerCase()
  } catch {
    return null
  }
}

/**
 * A mutating request must name this host via Origin, or else Referer.
 * `x-forwarded-host` is accepted because Cloudflare Tunnel keeps the public host there.
 */
export function originAllowed(input: {
  host: string | null
  forwardedHost: string | null
  origin: string | null
  referer: string | null
}): boolean {
  const expected = new Set<string>()
  const host = headerHost(input.host)
  const forwarded = headerHost(input.forwardedHost)
  if (host) expected.add(host)
  if (forwarded) expected.add(forwarded)
  if (expected.size === 0) return false

  const presented = originOf(input.origin) || originOf(input.referer)
  if (!presented) return false
  return expected.has(presented)
}

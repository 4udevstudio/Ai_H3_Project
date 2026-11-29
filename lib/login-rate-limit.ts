const WINDOW_MS = Number(process.env.LOGIN_WINDOW_SEC ?? 15 * 60) * 1000
const MAX_ATTEMPTS = Number(process.env.LOGIN_MAX_ATTEMPTS ?? 8)

const failures = new Map<string, number[]>()

export function loginRateKey(ip: string, email: string): string {
  return `${ip.trim()}\n${email.trim().toLowerCase()}`
}

export function loginRetryAfterSec(key: string, now = Date.now()): number | null {
  const recent = prune(key, now)
  if (recent.length < MAX_ATTEMPTS) return null
  const oldest = recent[0] ?? now
  return Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000))
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  const recent = prune(key, now)
  recent.push(now)
  failures.set(key, recent)
}

export function clearLoginFailures(key: string): void {
  failures.delete(key)
}

export function resetLoginRateLimit(): void {
  failures.clear()
}

function prune(key: string, now: number): number[] {
  const cutoff = now - WINDOW_MS
  const recent = (failures.get(key) ?? []).filter((stamp) => stamp >= cutoff)
  failures.set(key, recent)
  return recent
}

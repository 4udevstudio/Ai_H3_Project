/**
 * Same-origin post-login path. Rejects protocol-relative URLs, schemes, and backslashes.
 */
export function safeNextPath(input: string | null | undefined): string {
  if (!input) return '/'

  let value = input.trim()
  if (!value) return '/'

  try {
    value = decodeURIComponent(value)
  } catch {
    return '/'
  }

  if (!value.startsWith('/')) return '/'
  if (value.startsWith('//') || value.startsWith('/\\')) return '/'
  if (value.includes('\\') || value.includes('://')) return '/'
  if (/[\u0000-\u001F\u007F]/.test(value)) return '/'
  if (value === '/login' || value.startsWith('/login?') || value.startsWith('/login/')) return '/'

  return value
}

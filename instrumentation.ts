export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { warnIfInsecureSeed } = await import('@/lib/auth')
  warnIfInsecureSeed()
}

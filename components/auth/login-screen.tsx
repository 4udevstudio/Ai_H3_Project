'use client'

import * as React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { Clapperboard, Loader2, ShieldAlert } from 'lucide-react'

import { PasswordField } from '@/components/auth/password-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { APP_CREDIT, APP_NAME, APP_TAGLINE } from '@/lib/app-config'
import { login } from '@/lib/auth-api'
import { AuthRequestError, loginErrorCopy } from '@/lib/auth-types'
import { safeNextPath } from '@/lib/safe-next'
import { cn } from '@/lib/utils'

const mockEnabled = process.env.NEXT_PUBLIC_AUTH_MOCK === '1'

export function LoginFallback() {
  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto grid min-h-dvh max-w-6xl items-center gap-10 px-5 py-16 lg:grid-cols-2">
        <div className="h-16 w-64 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
        <div className="h-96 animate-pulse rounded-3xl bg-muted/70 motion-reduce:animate-none" />
      </div>
    </div>
  )
}

export function LoginScreen() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const reduce = useReducedMotion()
  const [email, setEmail] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<{ title: string; hint: string } | null>(null)
  const [retryUntil, setRetryUntil] = React.useState<number | null>(null)
  const [now, setNow] = React.useState(() => Date.now())

  React.useEffect(() => {
    if (!retryUntil) return
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [retryUntil])

  const secondsLeft = retryUntil ? Math.max(0, Math.ceil((retryUntil - now) / 1000)) : 0
  const locked = secondsLeft > 0

  const fade = (delay = 0) =>
    reduce
      ? { initial: false as const, animate: { opacity: 1 }, transition: { duration: 0 } }
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.55, delay, ease: 'easeOut' as const },
        }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (pending || locked) return
    setError(null)
    setPending(true)
    try {
      await login(email.trim(), password)
      router.push(safeNextPath(searchParams.get('next')))
      router.refresh()
    } catch (err) {
      if (err instanceof AuthRequestError) {
        setError(loginErrorCopy(err.code))
        if (err.code === 'too_many_attempts' && err.retryAfterSec && err.retryAfterSec > 0) {
          setRetryUntil(Date.now() + err.retryAfterSec * 1000)
          setNow(Date.now())
        } else {
          setRetryUntil(null)
        }
      } else {
        setError({ title: 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองอีกครั้ง', hint: 'Could not sign in' })
        setRetryUntil(null)
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="relative min-h-dvh overflow-hidden bg-background text-foreground">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-[-8%] h-[32rem] w-[46rem] rounded-full bg-primary/25 blur-3xl" />
        <div className="absolute top-[-8%] right-[-6%] h-80 w-[28rem] rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,color-mix(in_oklch,var(--background)_78%,black)_78%)]" />
        <div className="absolute inset-0 opacity-[0.045] [background-image:repeating-linear-gradient(to_bottom,currentColor_0,currentColor_1px,transparent_1px,transparent_4px)]" />
      </div>
      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col justify-center px-5 py-10 sm:px-8 lg:px-16">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,26rem)] lg:gap-16">
          <motion.div {...fade(0)} className="max-w-xl">
            <p className="mb-4 inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.28em] text-primary uppercase">
              <Clapperboard className="size-3.5" />
              เข้าสู่ระบบ
            </p>
            <h1 className="font-display text-5xl leading-none font-semibold tracking-tight text-balance sm:text-7xl">
              <span className="bg-gradient-to-br from-foreground via-foreground to-primary bg-clip-text text-transparent">
                {APP_NAME}
              </span>
            </h1>
            <p className="mt-5 max-w-md text-base text-muted-foreground sm:text-lg">{APP_TAGLINE}</p>
            <div className="mt-6 h-px w-24 bg-gradient-to-r from-primary to-transparent" />
            <p className="mt-6 text-xs tracking-[0.18em] text-muted-foreground uppercase">{APP_CREDIT}</p>
          </motion.div>
          <motion.div {...fade(0.12)}>
            <form
              onSubmit={submit}
              className="rounded-3xl border border-primary/25 bg-card/80 p-5 shadow-[0_22px_50px_-28px_color-mix(in_oklch,var(--foreground)_42%,transparent)] ring-1 ring-primary/15 backdrop-blur-md sm:p-7"
            >
              <div className="mb-6">
                <h2 className="font-display text-2xl font-semibold tracking-tight">เปิดห้องตัดต่อ</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  ใช้อีเมลและรหัสผ่านที่ผู้ดูแลออกให้
                  <span className="mt-0.5 block text-[11px] tracking-wide">Sign in with your studio account</span>
                </p>
              </div>
              <div className="grid gap-4">
                <label htmlFor="email" className="grid gap-1.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium">อีเมล</span>
                    <span className="text-[11px] tracking-wide text-muted-foreground">Email</span>
                  </span>
                  <Input
                    id="email"
                    data-testid="login-email"
                    type="email"
                    inputMode="email"
                    autoComplete="username"
                    required
                    value={email}
                    disabled={pending}
                    placeholder="you@studio.local"
                    onChange={(event) => setEmail(event.target.value)}
                    className="h-11 bg-background/60"
                  />
                </label>
                <PasswordField
                  id="password"
                  label="รหัสผ่าน"
                  hint="Password"
                  value={password}
                  onChange={setPassword}
                  autoComplete="current-password"
                  disabled={pending}
                  testId="login-password"
                  describedBy={error ? 'login-error' : undefined}
                />
                {error ? (
                  <div
                    id="login-error"
                    data-testid="login-error"
                    role="alert"
                    className="flex gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 px-3 py-3 text-sm text-destructive"
                  >
                    <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="font-medium">{error.title}</p>
                      <p className="text-[11px] tracking-wide opacity-80">{error.hint}</p>
                      {locked ? <p className="mt-1 font-medium tabular-nums">ลองใหม่ได้อีกใน {secondsLeft} วินาที</p> : null}
                    </div>
                  </div>
                ) : null}
                <Button
                  type="submit"
                  data-testid="login-submit"
                  disabled={pending || locked}
                  className={cn('h-11 w-full text-sm font-semibold tracking-wide')}
                >
                  {pending ? <Loader2 className="size-4 animate-spin" /> : null}
                  {locked ? `รอ ${secondsLeft} วินาที` : pending ? 'กำลังเข้าสู่ระบบ' : 'เข้าสู่ระบบ'}
                </Button>
              </div>
              {mockEnabled ? (
                <p className="mt-4 text-center text-[11px] text-muted-foreground">โหมดตัวอย่าง · admin@studio.local</p>
              ) : null}
            </form>
          </motion.div>
        </div>
      </div>
    </div>
  )
}

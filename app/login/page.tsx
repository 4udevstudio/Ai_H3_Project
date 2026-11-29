'use client'

/** Minimal stand-in. feature/frontend-auth replaces this page. */
import { useState } from 'react'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      setError(body.error || 'login_failed')
      return
    }
    const next = new URLSearchParams(window.location.search).get('next') || '/'
    const safe = next.startsWith('/') && !next.startsWith('//') ? next : '/'
    window.location.assign(safe)
  }

  return (
    <main style={{ maxWidth: 360, margin: '4rem auto', fontFamily: 'sans-serif' }}>
      <h1>ReelFire</h1>
      <p>4udevstudio By Firework</p>
      <form onSubmit={onSubmit}>
        <label>
          Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
        </label>
        <label>
          Password
          <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" required />
        </label>
        <button type="submit">Log in</button>
      </form>
      {error ? <p role="alert">{error}</p> : null}
    </main>
  )
}

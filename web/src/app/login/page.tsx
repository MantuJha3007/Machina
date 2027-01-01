'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import React, { Suspense, useEffect, useState } from 'react'
import GoogleSignInButton from '@/components/GoogleSignInButton'
import { api } from '@/lib/api'

function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const oauthError = params.get('error') || ''

  const [dark, setDark] = useState(true)
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(oauthError)
  const [needsVerify, setNeedsVerify] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    if (oauthError) setError(oauthError)
  }, [oauthError])

  useEffect(() => {
    api
      .me()
      .then(() => router.replace('/dashboard/'))
      .catch(() => {})
    api
      .health()
      .then((h) => setGoogleEnabled(Boolean(h.google_oauth)))
      .catch(() => setGoogleEnabled(false))
  }, [router])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNeedsVerify(false)
    try {
      await api.login(email, password)
      router.replace('/dashboard/')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(msg)
      if (/verify your email/i.test(msg)) setNeedsVerify(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-shell">
      <header>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            M
          </div>
          <h1>Machina</h1>
        </div>
        <span className="subtitle">2.5D topology optimization · local workspace</span>
        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setDark((d) => !d)}
            aria-label="Toggle color theme"
          >
            {dark ? '☀ Light' : '☾ Dark'}
          </button>
        </div>
      </header>

      <div className="auth-body">
        <div className="auth-card">
          <div>
            <h1>Sign in</h1>
            <p className="lead">Access your saved CAD parts, optimization runs, and reports.</p>
          </div>

          {error && (
            <div className="error" role="alert">
              <span>{error}</span>
            </div>
          )}

          {needsVerify && (
            <div className="auth-notice">
              Account not verified yet.{' '}
              <Link href={`/register/?verify=${encodeURIComponent(email)}`}>
                Enter verification code
              </Link>
            </div>
          )}

          <form className="auth-form" onSubmit={submit}>
            <label className="auth-field">
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label className="auth-field">
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
              />
            </label>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <GoogleSignInButton enabled={googleEnabled} />

          <div className="auth-links">
            <Link href="/forgot-password/">Forgot password?</Link>
            <span>
              New here? <Link href="/register/">Create account</Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="empty">Loading…</div>}>
      <LoginForm />
    </Suspense>
  )
}

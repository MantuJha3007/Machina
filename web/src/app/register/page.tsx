'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import React, { Suspense, useEffect, useState } from 'react'
import GoogleSignInButton from '@/components/GoogleSignInButton'
import { api } from '@/lib/api'

function RegisterForm() {
  const router = useRouter()
  const params = useSearchParams()
  const initialVerifyEmail = params.get('verify') || ''

  const [dark, setDark] = useState(true)
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)
  const [step, setStep] = useState<'form' | 'verify'>(initialVerifyEmail ? 'verify' : 'form')
  const [name, setName] = useState('')
  const [email, setEmail] = useState(initialVerifyEmail)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    api
      .health()
      .then((h) => setGoogleEnabled(Boolean(h.google_oauth)))
      .catch(() => setGoogleEnabled(false))
  }, [])

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await api.register(name, email, password)
      setEmail(r.email || email)
      setNotice(r.message || 'Verification code sent.')
      setStep('verify')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const submitVerify = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.verifyEmail(email, code)
      router.replace('/dashboard/')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await api.resendCode(email, 'verify')
      setNotice(r.message || 'New code sent.')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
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
            <h1>{step === 'form' ? 'Create account' : 'Verify email'}</h1>
            <p className="lead">
              {step === 'form'
                ? 'Sign up to keep your projects and optimization runs isolated.'
                : `Enter the 6-digit code sent for ${email}.`}
            </p>
          </div>

          {error && (
            <div className="error" role="alert">
              <span>{error}</span>
            </div>
          )}

          {notice && <div className="auth-notice">{notice}</div>}

          {step === 'form' ? (
            <>
            <form className="auth-form" onSubmit={submitRegister}>
              <label className="auth-field">
                Full name
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Engineer name"
                />
              </label>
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
                Password (min 8 characters)
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </label>
              <button type="submit" className="primary" disabled={busy}>
                {busy ? 'Creating account…' : 'Create account'}
              </button>
            </form>
            <GoogleSignInButton enabled={googleEnabled} />
            </>
          ) : (
            <form className="auth-form" onSubmit={submitVerify}>
              <label className="auth-field">
                6-digit verification code
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  className="otp-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                />
              </label>
              <button type="submit" className="primary" disabled={busy}>
                {busy ? 'Verifying…' : 'Verify and continue'}
              </button>
              <button type="button" onClick={resend} disabled={busy}>
                Resend code
              </button>
            </form>
          )}

          <div className="auth-links">
            <Link href="/login/">Back to sign in</Link>
            {step === 'verify' && (
              <button type="button" className="link" onClick={() => setStep('form')}>
                Change email
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="empty">Loading…</div>}>
      <RegisterForm />
    </Suspense>
  )
}

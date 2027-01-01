'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useEffect, useState } from 'react'
import { api } from '@/lib/api'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [dark, setDark] = useState(true)
  const [step, setStep] = useState<'request' | 'reset'>('request')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  const requestCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await api.forgotPassword(email)
      setNotice(r.message || 'If an account exists, a reset code was sent.')
      setStep('reset')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const r = await api.resetPassword(email, code, newPassword)
      setNotice(r.message || 'Password updated.')
      setTimeout(() => router.replace('/login/'), 900)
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
            <h1>{step === 'request' ? 'Reset password' : 'Set new password'}</h1>
            <p className="lead">
              {step === 'request'
                ? 'We will send a 6-digit reset code to your registered email.'
                : `Enter the reset code for ${email} and choose a new password.`}
            </p>
          </div>

          {error && (
            <div className="error" role="alert">
              <span>{error}</span>
            </div>
          )}
          {notice && <div className="auth-notice">{notice}</div>}

          {step === 'request' ? (
            <form className="auth-form" onSubmit={requestCode}>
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
              <button type="submit" className="primary" disabled={busy}>
                {busy ? 'Sending…' : 'Send reset code'}
              </button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={submitReset}>
              <label className="auth-field">
                6-digit reset code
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
              <label className="auth-field">
                New password (min 8 characters)
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </label>
              <button type="submit" className="primary" disabled={busy}>
                {busy ? 'Updating…' : 'Update password'}
              </button>
            </form>
          )}

          <div className="auth-links">
            <Link href="/login/">Back to sign in</Link>
            {step === 'reset' && (
              <button type="button" className="link" onClick={() => setStep('request')}>
                Request new code
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

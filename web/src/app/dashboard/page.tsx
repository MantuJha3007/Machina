'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import type { AuthUser, HealthResponse, RunSummary } from '@/types/lwd'

function statusBadge(status: string) {
  if (status === 'done') return 'pass'
  if (status === 'failed' || status === 'cancelled') return 'fail'
  return 'warning'
}

export default function DashboardPage() {
  const router = useRouter()
  const [dark, setDark] = useState(true)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [runs, setRuns] = useState<RunSummary[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    let active = true
    Promise.all([api.me(), api.health(), api.runs()])
      .then(([meRes, hRes, rRes]) => {
        if (!active) return
        setUser(meRes.user)
        setHealth(hRes)
        setRuns(rRes)
      })
      .catch((err) => {
        if (!active) return
        const msg = err instanceof Error ? err.message : String(err)
        if (/authentication|session/i.test(msg)) router.replace('/login/')
        else setError(msg)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [router])

  const stats = useMemo(() => {
    const total = runs.length
    const verified = runs.filter((r) => r.verdict === 'Independently verified').length
    const activeJobs = runs.filter((r) => r.status === 'queued' || r.status === 'running').length
    const savings = runs
      .map((r) => r.mass_saving)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    const bestSaving = savings.length ? Math.max(...savings) : null
    return { total, verified, activeJobs, bestSaving }
  }, [runs])

  const handleLogout = async () => {
    try {
      await api.logout()
    } finally {
      router.replace('/login/')
    }
  }

  if (loading || !user) {
    return (
      <div className="empty" style={{ minHeight: '100vh' }}>
        <div className="empty-card">
          <h3>Machina Dashboard</h3>
          <p>{error || 'Loading your workspace…'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="dash-shell">
      <header>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            M
          </div>
          <h1>Machina</h1>
        </div>
        <nav className="nav-links" aria-label="Primary navigation">
          <Link href="/dashboard/" className="nav-link active">
            Dashboard
          </Link>
          <Link href="/workspace/" className="nav-link">
            Workspace
          </Link>
        </nav>
        <div className="header-actions">
          <span className="user-pill" title={user.email}>
            {user.email}
          </span>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setDark((d) => !d)}
            aria-label="Toggle color theme"
          >
            {dark ? '☀ Light' : '☾ Dark'}
          </button>
          <button type="button" className="theme-toggle" onClick={handleLogout}>
            Logout
          </button>
          {health && (
            <span className={`pill ${health.calculix ? 'ok' : 'bad'}`}>
              {health.calculix ? 'CalculiX ready' : 'CalculiX unavailable: start Docker'}
            </span>
          )}
        </div>
      </header>

      <div className="dash-main">
        <div className="dash-hero">
          <div>
            <h2>Welcome back, {user.name}</h2>
            <small>
              Overview of your topology optimization runs. Engineering prototype — not a safety
              certification.
            </small>
          </div>
          <Link href="/workspace/" className="button primary">
            Open Workspace
          </Link>
        </div>

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <div className="dash-kpis">
          <div className="kpi-card">
            <div className="kpi-label">Total runs</div>
            <div className="kpi-value">{stats.total}</div>
            <div className="kpi-sub">last 30 recorded</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Independently verified</div>
            <div className="kpi-value">{stats.verified}</div>
            <div className="kpi-sub">passed all automated checks</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Active / queued</div>
            <div className="kpi-value">{stats.activeJobs}</div>
            <div className="kpi-sub">running in worker</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Best mass saving</div>
            <div className="kpi-value">
              {stats.bestSaving != null ? `${(stats.bestSaving * 100).toFixed(1)}%` : '—'}
            </div>
            <div className="kpi-sub">CalculiX verified volume</div>
          </div>
        </div>

        <div>
          <div className="section-label">Quick launch</div>
          <div className="dash-quick">
            <Link href="/workspace/" className="quick-card">
              <strong>Upload STEP part</strong>
              <span>Custom 2.5D solid ≤ 20 MB</span>
            </Link>
            <Link href="/workspace/?benchmark=bracket" className="quick-card">
              <strong>Wall bracket</strong>
              <span>150 × 100 × 6 mm · 2000 N</span>
            </Link>
            <Link href="/workspace/?benchmark=robot_link" className="quick-card">
              <strong>Robot link</strong>
              <span>180 × 60 × 8 mm · 800 N</span>
            </Link>
            <Link href="/workspace/?benchmark=cantilever" className="quick-card">
              <strong>Cantilever</strong>
              <span>200 × 20 × 10 mm · 100 N</span>
            </Link>
          </div>
        </div>

        <div className="dash-panel">
          <div className="dash-panel-head">
            <h2>Recent runs</h2>
            <span className="step-meta">{runs.length} shown</span>
          </div>
          {runs.length === 0 ? (
            <div style={{ padding: 20 }}>
              <small>No runs yet. Launch a benchmark or upload a STEP part in the Workspace.</small>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="runs-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Geometry</th>
                    <th>Mode</th>
                    <th>Status</th>
                    <th>Verdict</th>
                    <th>Mass saved</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">#{r.id}</td>
                      <td>{r.geometry}</td>
                      <td className="mono">{r.mode}</td>
                      <td>
                        <span className={`badge ${statusBadge(r.status)}`}>{r.status}</span>
                      </td>
                      <td>{r.verdict || '—'}</td>
                      <td className="mono">
                        {r.mass_saving != null ? `${(r.mass_saving * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td className="mono">
                        {r.created ? new Date(r.created * 1000).toLocaleString() : '—'}
                      </td>
                      <td>
                        <div className="dash-actions">
                          <Link href={`/workspace/?run=${r.id}`} className="button">
                            Open
                          </Link>
                          {r.status === 'done' && (
                            <>
                              <a href={`/api/runs/${r.id}/exports/pdf`} className="button">
                                PDF
                              </a>
                              {r.mode !== 'baseline' && (
                                <a href={`/api/runs/${r.id}/exports/step`} className="button">
                                  STEP
                                </a>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

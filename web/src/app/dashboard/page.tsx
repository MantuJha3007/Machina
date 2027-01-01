'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useEffect, useMemo, useState } from 'react'
import { api } from '@/lib/api'
import type { AuthUser, HealthResponse, RunSummary } from '@/types/lwd'

type DashTab = 'overview' | 'product' | 'scope'
type StatusFilter = 'all' | 'verified' | 'failed' | 'active'
type BenchKey = 'bracket' | 'robot_link' | 'cantilever'
type TrendMode = 'runs' | 'benchmarks'

interface BenchData {
  key: BenchKey
  name: string
  dims: string
  load: string
  savingPct: number
  origG: number
  optG: number
  origDisp: number
  thinDisp: number
  optDisp: number
  limitDisp: number
  origSf: number
  thinSf: number
  optSf: number
  status: 'pass' | 'fail'
  label: string
  note: string
}

// Saved benchmark data verbatim from benchmarks/RESULTS.md (CalculiX C3D10).
const BENCHMARKS: BenchData[] = [
  {
    key: 'bracket',
    name: 'Wall bracket',
    dims: '150 × 100 × 6 mm',
    load: '2000 N',
    savingPct: 59.8,
    origG: 242.6,
    optG: 97.6,
    origDisp: 0.094,
    thinDisp: 0.2338,
    optDisp: 0.1873,
    limitDisp: 0.2,
    origSf: 4.27,
    thinSf: 1.72,
    optSf: 4.81,
    status: 'pass',
    label: 'Verified',
    note: 'At the same 97.6 g mass, the thinner plate exceeds the 0.200 mm limit and drops to SF 1.72.',
  },
  {
    key: 'robot_link',
    name: 'Robot link',
    dims: '180 × 60 × 8 mm',
    load: '800 N',
    savingPct: 44.4,
    origG: 200.3,
    optG: 111.4,
    origDisp: 0.1036,
    thinDisp: 0.186,
    optDisp: 0.1319,
    limitDisp: 0.2,
    origSf: 12.03,
    thinSf: 6.7,
    optSf: 9.3,
    status: 'pass',
    label: 'Verified',
    note: '2D solid displacement and CalculiX 3D agree within 2.27%.',
  },
  {
    key: 'cantilever',
    name: 'Cantilever beam',
    dims: '200 × 20 × 10 mm',
    load: '100 N',
    savingPct: 48.2,
    origG: 108.0,
    optG: 56.0,
    origDisp: 0.5833,
    thinDisp: 1.1267,
    optDisp: 1.0011,
    limitDisp: 1.5,
    origSf: 9.79,
    thinSf: 4.99,
    optSf: 3.72,
    status: 'fail',
    label: 'Checks failed',
    note: 'Flagged by manufacturing check: 18 thin-wall regions below 4.0 mm limit.',
  },
]

const PIPELINE_STEPS = [
  {
    num: '01',
    title: 'CAD Import',
    desc: 'Upload a constant-thickness prismatic STEP solid (≤ 20 MB). Outer profile, holes, and local (U, V, W) frame are extracted automatically.',
  },
  {
    num: '02',
    title: 'Loads & Constraints',
    desc: 'Pick from four handbook materials, fix side faces or bolt holes, apply in-plane forces [Fx, Fy], set limits, and define keep regions.',
  },
  {
    num: '03',
    title: '2D & 3D Baseline',
    desc: 'Plane-stress Q4 FEM evaluates the solid part alongside an independent CalculiX 3D C3D10 baseline solve.',
  },
  {
    num: '04',
    title: 'SIMP Optimization',
    desc: 'Robust eroded/dilated SIMP with cone filtering, boundary padding, Heaviside projection, and OC updates removes low-stress material.',
  },
  {
    num: '05',
    title: 'CAD Rebuild',
    desc: 'Density contours at 0.5 are smoothed, simplified, extruded, and intersected with the original solid so walls and bolt holes stay exact.',
  },
  {
    num: '06',
    title: 'Independent Verify',
    desc: 'Netgen + CalculiX checks coarse, refined (0.65×), and equal-mass thinner-plate meshes, plus manufacturing checks and PDF/STEP/STL export.',
  },
]

const STACK_ROWS: Array<[string, string]> = [
  ['Frontend', 'Next.js 16 (TypeScript, App Router, static export), React 19, Three.js / R3F'],
  ['Backend', 'Python FastAPI, SQLite (WAL + versioned migrations), single job worker'],
  ['CAD Kernel', 'OpenCASCADE via build123d (STEP import/export, STL, booleans)'],
  ['Optimizer', 'In-house 2D Q4 FEM (SciPy splu) + robust SIMP with OC update'],
  ['Verification', 'Netgen C3D10 mesher + CalculiX ccx (isolated container)'],
  ['Reports', 'ReportLab A4 PDF + matplotlib field & convergence plots'],
]

function statusBadge(status: string) {
  if (status === 'done') return 'pass'
  if (status === 'failed' || status === 'cancelled') return 'fail'
  return 'warning'
}

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const W = 84
  const H = 26
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || 1
  const pts = values
    .map((v, i) => {
      const x = 2 + (i / (values.length - 1)) * (W - 4)
      const y = 3 + (1 - (v - lo) / span) * (H - 6)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <svg className="kpi-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <polyline points={pts} />
    </svg>
  )
}

function PartIcon({ kind }: { kind: 'upload' | BenchKey }) {
  if (kind === 'upload') {
    return (
      <svg className="part-svg" viewBox="0 0 80 44" aria-hidden="true">
        <rect x="14" y="6" width="52" height="32" rx="4" fill="none" stroke="currentColor" strokeDasharray="4 3" strokeWidth="1.4" opacity="0.6" />
        <path d="M40 28V15m0 0-5 5m5-5 5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (kind === 'bracket') {
    return (
      <svg className="part-svg" viewBox="0 0 80 44" aria-hidden="true">
        <path d="M12 6h50v12h6v8h-6v12H12z" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="20" cy="13" r="3" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="20" cy="31" r="3" fill="var(--surface)" stroke="currentColor" strokeWidth="1.4" />
        <line x1="68" y1="18" x2="68" y2="26" stroke="var(--accent)" strokeWidth="2.4" />
      </svg>
    )
  }
  if (kind === 'robot_link') {
    return (
      <svg className="part-svg" viewBox="0 0 80 44" aria-hidden="true">
        <rect x="10" y="10" width="60" height="24" rx="12" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="22" cy="22" r="5" fill="var(--surface)" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="58" cy="22" r="5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.6" />
      </svg>
    )
  }
  return (
    <svg className="part-svg" viewBox="0 0 80 44" aria-hidden="true">
      <rect x="8" y="16" width="64" height="12" rx="1.5" fill="currentColor" opacity="0.12" stroke="currentColor" strokeWidth="1.4" />
      <line x1="8" y1="16" x2="8" y2="28" stroke="currentColor" strokeWidth="2.8" />
      <line x1="72" y1="16" x2="72" y2="28" stroke="var(--accent)" strokeWidth="2.4" />
    </svg>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const [dark, setDark] = useState(true)
  const [tab, setTab] = useState<DashTab>('overview')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [selectedBench, setSelectedBench] = useState<BenchKey>('bracket')
  const [trendMode, setTrendMode] = useState<TrendMode>('runs')
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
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
        const hasSavings = rRes.some((r) => typeof r.mass_saving === 'number')
        if (!hasSavings) setTrendMode('benchmarks')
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
    const done = runs.filter((r) => r.status === 'done').length
    const verified = runs.filter((r) => r.verdict === 'Independently verified').length
    const activeJobs = runs.filter((r) => r.status === 'queued' || r.status === 'running').length
    const orderedSavings = [...runs]
      .reverse()
      .filter((r): r is RunSummary & { mass_saving: number } => typeof r.mass_saving === 'number')
    const savingsVals = orderedSavings.map((r) => r.mass_saving * 100)
    const bestSaving = savingsVals.length ? Math.max(...savingsVals) : null
    const passRate = done > 0 ? Math.round((verified / done) * 100) : null
    return { total, done, verified, activeJobs, bestSaving, passRate, orderedSavings, savingsVals }
  }, [runs])

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase()
    return runs.filter((r) => {
      if (statusFilter === 'verified' && r.verdict !== 'Independently verified') return false
      if (
        statusFilter === 'failed' &&
        r.status !== 'failed' &&
        r.status !== 'cancelled' &&
        !(r.status === 'done' && r.verdict === 'Checks failed')
      ) {
        return false
      }
      if (statusFilter === 'active' && r.status !== 'queued' && r.status !== 'running') return false
      if (q && !r.geometry.toLowerCase().includes(q) && !`#${r.id}`.includes(q) && !r.mode.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [runs, statusFilter, search])

  const bench = BENCHMARKS.find((b) => b.key === selectedBench) || BENCHMARKS[0]
  const dispScale = Math.max(bench.origDisp, bench.thinDisp, bench.optDisp, bench.limitDisp) * 1.12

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
          <h3>Machina</h3>
          <p>{error || 'Loading your dashboard…'}</p>
        </div>
      </div>
    )
  }

  const trendPoints =
    trendMode === 'runs'
      ? stats.orderedSavings.map((r) => ({
          label: `#${r.id}`,
          title: `${r.geometry} (#${r.id})`,
          value: r.mass_saving * 100,
          sub: r.verdict || r.status,
        }))
      : BENCHMARKS.map((b) => ({
          label: b.key === 'bracket' ? 'Bracket' : b.key === 'robot_link' ? 'Robot link' : 'Cantilever',
          title: b.name,
          value: b.savingPct,
          sub: `${b.origG.toFixed(1)} g → ${b.optG.toFixed(1)} g (${b.label})`,
        }))

  const activePoint = hoverIdx != null ? trendPoints[hoverIdx] : null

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

      <main className="dash-main">
        {/* Quiet top bar: greeting + progressive tabs + primary CTA */}
        <div className="dash-topbar">
          <div>
            <h2>Welcome back, {user.name}</h2>
            <p className="dash-subtitle">
              2.5D topology optimization for flat parts · mm, N, MPa · prototype, not certified
            </p>
          </div>
          <Link href="/workspace/" className="button primary cta-solid">
            Open Workspace
          </Link>
        </div>

        <div className="dash-tabs" role="tablist" aria-label="Dashboard sections">
          {(
            [
              ['overview', 'Overview'],
              ['product', 'How Machina works'],
              ['scope', 'Scope & Stack'],
            ] as Array<[DashTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'dash-tab active' : 'dash-tab'}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <div className="error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {tab === 'overview' && (
          <>
            {/* TIER 1: 4 Headline KPI Cards (big numbers, clear labels, quick context) */}
            <section className="dash-kpis" aria-label="Headline metrics">
              <div className="metric-tile">
                <span className="metric-label">Total runs</span>
                <div className="metric-val-row">
                  <strong className="metric-num">{stats.total}</strong>
                </div>
                <span className="metric-ctx">
                  {stats.done} completed · last 30 stored
                </span>
              </div>

              <div className="metric-tile">
                <span className="metric-label">Verified pass rate</span>
                <div className="metric-val-row">
                  <strong className="metric-num">
                    {stats.passRate != null ? `${stats.passRate}%` : '—'}
                  </strong>
                  {stats.passRate != null && (
                    <span className={`metric-delta ${stats.passRate >= 50 ? 'ok' : 'bad'}`}>
                      {stats.verified}/{stats.done}
                    </span>
                  )}
                </div>
                <span className="metric-ctx">Independently verified in CalculiX</span>
              </div>

              <div className="metric-tile">
                <span className="metric-label">Best mass saving</span>
                <div className="metric-val-row">
                  <strong className="metric-num">
                    {stats.bestSaving != null ? `${stats.bestSaving.toFixed(1)}%` : '—'}
                  </strong>
                  <Sparkline values={stats.savingsVals} />
                </div>
                <span className="metric-ctx">
                  {stats.bestSaving != null ? 'Across your completed runs' : 'Run a part to populate'}
                </span>
              </div>

              <div className="metric-tile">
                <span className="metric-label">Active / queued</span>
                <div className="metric-val-row">
                  <strong className="metric-num">{stats.activeJobs}</strong>
                  <span className={`metric-delta ${stats.activeJobs > 0 ? 'warn' : 'muted'}`}>
                    {stats.activeJobs > 0 ? 'Processing' : 'Idle'}
                  </span>
                </div>
                <span className="metric-ctx">Single local worker queue</span>
              </div>
            </section>

            {/* TIER 2: 2 Question-Led Visual Charts */}
            <section className="dash-charts" aria-label="Analytical views">
              <div className="viz-card">
                <div className="viz-head">
                  <div>
                    <h3>How much mass is removed per design?</h3>
                    <span className="viz-sub">
                      {trendMode === 'runs'
                        ? 'Your completed optimization runs (% mass saved, CalculiX volume)'
                        : 'Saved reference benchmarks (% mass saved, benchmarks/RESULTS.md)'}
                    </span>
                  </div>
                  <div className="seg-toggle" role="group" aria-label="Data source">
                    <button
                      type="button"
                      className={trendMode === 'runs' ? 'on' : ''}
                      onClick={() => {
                        setTrendMode('runs')
                        setHoverIdx(null)
                      }}
                    >
                      My runs
                    </button>
                    <button
                      type="button"
                      className={trendMode === 'benchmarks' ? 'on' : ''}
                      onClick={() => {
                        setTrendMode('benchmarks')
                        setHoverIdx(null)
                      }}
                    >
                      Reference
                    </button>
                  </div>
                </div>

                {trendPoints.length === 0 ? (
                  <div className="viz-empty">
                    <p>No completed optimization runs yet.</p>
                    <button type="button" className="link" onClick={() => setTrendMode('benchmarks')}>
                      View saved reference benchmarks →
                    </button>
                  </div>
                ) : (
                  <div className="bar-chart" onMouseLeave={() => setHoverIdx(null)}>
                    {trendPoints.map((pt, i) => {
                      const heightPct = Math.max(8, Math.min(100, (pt.value / 75) * 100))
                      return (
                        <div
                          key={`${pt.label}-${i}`}
                          className={`bar-col ${hoverIdx === i ? 'hovered' : ''}`}
                          onMouseEnter={() => setHoverIdx(i)}
                        >
                          <span className="bar-val">{pt.value.toFixed(1)}%</span>
                          <div className="bar-rail">
                            <span
                              className={`bar-fill ${trendMode === 'runs' ? 'accent' : 'neutral'}`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="bar-lbl">{pt.label}</span>
                        </div>
                      )
                    })}
                  </div>
                )}

                <div className="viz-foot">
                  {activePoint ? (
                    <span>
                      <strong>{activePoint.title}:</strong> {activePoint.value.toFixed(1)}% lighter ·{' '}
                      {activePoint.sub}
                    </span>
                  ) : (
                    <span>Hover a bar for exact mass-reduction details. Scale: 0–75%.</span>
                  )}
                </div>
              </div>

              <div className="viz-card">
                <div className="viz-head">
                  <div>
                    <h3>Does shaping beat uniformly thinning a plate?</h3>
                    <span className="viz-sub">
                      Max displacement (mm) vs limit · CalculiX C3D10 reference
                    </span>
                  </div>
                  <div className="seg-toggle" role="group" aria-label="Benchmark part">
                    {BENCHMARKS.map((b) => (
                      <button
                        key={b.key}
                        type="button"
                        className={selectedBench === b.key ? 'on' : ''}
                        onClick={() => setSelectedBench(b.key)}
                      >
                        {b.key === 'bracket' ? 'Bracket' : b.key === 'robot_link' ? 'Link' : 'Beam'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="comp-bars">
                  {[
                    {
                      name: 'Original solid',
                      sub: `${bench.origG.toFixed(1)} g · SF ${bench.origSf.toFixed(2)}`,
                      val: bench.origDisp,
                      tone: 'muted',
                    },
                    {
                      name: 'Equal-mass thin plate',
                      sub: `${bench.optG.toFixed(1)} g · SF ${bench.thinSf.toFixed(2)}`,
                      val: bench.thinDisp,
                      tone: bench.thinDisp > bench.limitDisp ? 'bad' : 'muted',
                    },
                    {
                      name: 'Optimized shape',
                      sub: `${bench.optG.toFixed(1)} g · SF ${bench.optSf.toFixed(2)}`,
                      val: bench.optDisp,
                      tone: bench.status === 'pass' ? 'ok' : 'bad',
                    },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="comp-row"
                      title={`${row.name}: ${row.val.toFixed(4)} mm (limit ${bench.limitDisp} mm)`}
                    >
                      <div className="comp-meta">
                        <span className="comp-name">{row.name}</span>
                        <span className="comp-val">
                          {row.val.toFixed(4)} mm <small>({row.sub})</small>
                        </span>
                      </div>
                      <div className="comp-track">
                        <span
                          className={`comp-fill ${row.tone}`}
                          style={{ width: `${Math.min(100, (row.val / dispScale) * 100)}%` }}
                        />
                        <i
                          className="comp-limit"
                          style={{ left: `${Math.min(98, (bench.limitDisp / dispScale) * 100)}%` }}
                          title={`Limit: ${bench.limitDisp} mm`}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="viz-foot">
                  <span>
                    <strong className={bench.status === 'pass' ? 'ok-text' : 'bad-text'}>
                      {bench.label}:
                    </strong>{' '}
                    {bench.note}
                  </span>
                  <Link href={`/workspace/?benchmark=${bench.key}`} className="foot-link">
                    Launch →
                  </Link>
                </div>
              </div>
            </section>

            {/* TIER 3: Detailed Filterable Table */}
            <section className="dash-table-section" aria-label="Recent runs">
              <div className="table-head">
                <div>
                  <h3>Which runs are done, verified, or need attention?</h3>
                  <span className="viz-sub">
                    Showing {filteredRuns.length} of {runs.length} recorded runs
                  </span>
                </div>
                <div className="table-controls">
                  <div className="seg-toggle" role="group" aria-label="Filter runs by status">
                    {(
                      [
                        ['all', 'All'],
                        ['verified', 'Verified'],
                        ['failed', 'Failed'],
                        ['active', 'Active'],
                      ] as Array<[StatusFilter, string]>
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className={statusFilter === key ? 'on' : ''}
                        onClick={() => setStatusFilter(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="search"
                    className="table-search"
                    placeholder="Filter part or #id…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Filter runs"
                  />
                </div>
              </div>

              {filteredRuns.length === 0 ? (
                <div className="empty-runs">
                  <p>
                    {runs.length === 0
                      ? 'No optimization runs yet. Start with a sample bracket or upload a STEP part.'
                      : 'No runs match the current filter.'}
                  </p>
                  {runs.length === 0 ? (
                    <Link href="/workspace/?benchmark=bracket" className="button primary cta-solid">
                      Launch Wall bracket
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setStatusFilter('all')
                        setSearch('')
                      }}
                    >
                      Clear filters
                    </button>
                  )}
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
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRuns.map((r) => {
                        const pct = typeof r.mass_saving === 'number' ? r.mass_saving * 100 : null
                        return (
                          <tr key={r.id}>
                            <td className="mono muted-cell">#{r.id}</td>
                            <td className="strong-cell">{r.geometry}</td>
                            <td className="mono muted-cell">{r.mode}</td>
                            <td>
                              <span className={`badge ${statusBadge(r.status)}`}>{r.status}</span>
                            </td>
                            <td>{r.verdict || '—'}</td>
                            <td>
                              {pct != null ? (
                                <div className="inline-bar-cell">
                                  <span className="mono">{pct.toFixed(1)}%</span>
                                  <div className="inline-bar">
                                    <span style={{ width: `${Math.min(100, Math.max(4, pct))}%` }} />
                                  </div>
                                </div>
                              ) : (
                                <span className="muted-cell">—</span>
                              )}
                            </td>
                            <td className="mono muted-cell">
                              {r.created ? new Date(r.created * 1000).toLocaleDateString() : '—'}
                            </td>
                            <td style={{ textAlign: 'right' }}>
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
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'product' && (
          <>
            <section className="product-lead">
              <h3>
                Why manufacture a component with 100% material when engineering analysis can identify
                where material is actually needed?
              </h3>
              <p>
                Machina turns flat, constant-thickness STEP parts into lighter, manufacturable CAD
                solids backed by an independent 3D CalculiX verification pass and a PDF evidence
                report.
              </p>
            </section>

            <section className="dash-section">
              <div className="section-head">
                <h3>Start a part</h3>
                <span className="viz-sub">Choose a sample geometry or upload your own STEP file</span>
              </div>
              <div className="dash-quick">
                <Link href="/workspace/" className="quick-card">
                  <PartIcon kind="upload" />
                  <strong>Upload STEP part</strong>
                  <span>Constant-thickness ≤ 20 MB</span>
                </Link>
                {BENCHMARKS.map((b) => (
                  <Link key={b.key} href={`/workspace/?benchmark=${b.key}`} className="quick-card">
                    <PartIcon kind={b.key} />
                    <strong>{b.name}</strong>
                    <span>
                      {b.dims} · {b.load}
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            <section className="dash-section">
              <div className="section-head">
                <h3>How the 6-step pipeline works</h3>
                <span className="viz-sub">Physics drives optimization and verification</span>
              </div>
              <div className="pipeline-grid">
                {PIPELINE_STEPS.map((step) => (
                  <div key={step.num} className="pipeline-step">
                    <span className="pipeline-num">{step.num}</span>
                    <strong>{step.title}</strong>
                    <p>{step.desc}</p>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'scope' && (
          <section className="info-split">
            <div className="info-card">
              <h3>Scope &amp; honest limitations</h3>
              <ul className="dot-list">
                <li className="dot-ok">
                  <span>
                    <strong>Supported:</strong> Single constant-thickness STEP solids, one in-plane
                    static load case, linear isotropic material, waterjet/laser/2.5-axis milling
                    raster checks.
                  </span>
                </li>
                <li className="dot-muted">
                  <span>
                    <strong>Not checked:</strong> Buckling, fatigue, vibration (modal), bolted-joint
                    contact, bolt preload, thermal, creep, and out-of-plane loads.
                  </span>
                </li>
                <li className="dot-warn">
                  <span>
                    <strong>Material values:</strong> Handbook figures (Al 6061-T6, Al 7075-T6,
                    Steel S235, Ti-6Al-4V) — confirm against supplier datasheets.
                  </span>
                </li>
                <li className="dot-muted">
                  <span>
                    <strong>AI warm start:</strong> Optional U-Net code exists, but no trained model
                    is installed. Every design is generated and verified by physics.
                  </span>
                </li>
                <li className="dot-warn">
                  <span>
                    <strong>Not a certification:</strong> Prototype only; no physical test or
                    commercial-solver comparison on optimized parts has been performed.
                  </span>
                </li>
              </ul>
            </div>

            <div className="info-card">
              <h3>Architecture &amp; stack</h3>
              <table className="stack-table">
                <tbody>
                  {STACK_ROWS.map(([layer, tech]) => (
                    <tr key={layer}>
                      <td>{layer}</td>
                      <td>{tech}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

'use client'

import Link from 'next/link'
import React, { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { AuthUser } from '@/types/lwd'

const STEPS = [
  {
    num: '01',
    title: 'Import STEP',
    desc: 'Upload a constant-thickness prismatic STEP solid (≤ 20 MB). Outer profile, holes, and frame extract automatically.',
  },
  {
    num: '02',
    title: 'Set Loads & Limits',
    desc: 'Choose a material, fix bolt holes or edges, apply in-plane forces [Fx, Fy], and set displacement, SF, and wall limits.',
  },
  {
    num: '03',
    title: '2D & 3D Baseline',
    desc: 'Our plane-stress Q4 FEM solver checks the original part alongside an independent CalculiX 3D C3D10 baseline.',
  },
  {
    num: '04',
    title: 'SIMP Optimize',
    desc: 'Robust eroded/dilated SIMP with density filtering, boundary padding, and OC updates removes low-stress material.',
  },
  {
    num: '05',
    title: 'CAD Rebuild',
    desc: 'Contours at 0.5 are smoothed, simplified, extruded, and intersected with your original solid so mounting holes stay exact.',
  },
  {
    num: '06',
    title: 'Independent Verify',
    desc: 'Netgen + CalculiX re-checks the rebuilt part on coarse, refined (0.65×), and equal-mass thin-plate meshes with PDF/STEP/STL export.',
  },
]

// Saved benchmark metrics from benchmarks/RESULTS.md (CalculiX C3D10).
const BENCHMARKS = [
  {
    key: 'bracket',
    name: 'Wall bracket',
    saving: '−59.8%',
    mass: '242.6 g → 97.6 g',
    retainPct: 40,
    disp: '0.1873 mm / 0.2 mm',
    sf: 'SF 4.81',
    status: 'pass' as const,
    label: 'Independently verified',
    note: 'Equal-mass thin plate deflects 0.2338 mm (fails limit) with SF 1.72 — shaping beats thinning.',
  },
  {
    key: 'robot_link',
    name: 'Robot link',
    saving: '−44.4%',
    mass: '200.3 g → 111.4 g',
    retainPct: 56,
    disp: '0.1319 mm / 0.2 mm',
    sf: 'SF 9.30',
    status: 'pass' as const,
    label: 'Independently verified',
    note: '2D solver and CalculiX 3D solid displacement agree within 2.27%.',
  },
  {
    key: 'cantilever',
    name: 'Cantilever beam',
    saving: '−48.2%',
    mass: '108.0 g → 56.0 g',
    retainPct: 52,
    disp: '1.0011 mm / 1.5 mm',
    sf: 'SF 3.72',
    status: 'fail' as const,
    label: 'Checks failed',
    note: 'Honestly flagged for minimum wall width (18 thin regions below 4.0 mm limit).',
  },
]

export default function LandingPage() {
  const [dark, setDark] = useState(true)
  const [user, setUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    let active = true
    api
      .me()
      .then((res) => {
        if (active) setUser(res.user)
      })
      .catch(() => {
        if (active) setUser(null)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="land-shell">
      <header>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            M
          </div>
          <h1>Machina</h1>
        </div>
        <nav className="nav-links" aria-label="Landing navigation">
          <a href="#how-it-works" className="nav-link">
            How it works
          </a>
          <a href="#benchmarks" className="nav-link">
            Benchmarks
          </a>
          <a href="#scope" className="nav-link">
            Scope
          </a>
        </nav>
        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setDark((d) => !d)}
            aria-label="Toggle color theme"
          >
            {dark ? '☀ Light' : '☾ Dark'}
          </button>
          {user ? (
            <>
              <Link href="/dashboard/" className="button ghost nav-btn">
                Dashboard
              </Link>
              <Link href="/workspace/" className="button primary cta-solid nav-btn">
                Open Workspace
              </Link>
            </>
          ) : (
            <>
              <Link href="/login/" className="button ghost nav-btn">
                Sign in
              </Link>
              <Link href="/register/" className="button primary cta-solid nav-btn">
                Get started
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="land-main">
        {/* Hero */}
        <section className="land-hero">
          <div className="land-hero-copy">
            <span className="land-eyebrow">2.5D Topology Optimization · Prototype v0.1.0</span>
            <h2 className="land-title">
              Remove unnecessary weight.
              <br />
              Verify every part independently.
            </h2>
            <p className="land-desc">
              Why manufacture a component with 100% material when engineering analysis can identify
              where material is actually needed? Upload a flat STEP solid, run robust SIMP
              optimization, and check the rebuilt part in a separate 3D solver (CalculiX).
            </p>
            <div className="hero-cta-row">
              <Link
                href={user ? '/workspace/' : '/register/'}
                className="button primary cta-solid land-cta"
              >
                {user ? 'Open Workspace' : 'Create account'}
              </Link>
              <a href="#benchmarks" className="button ghost land-cta">
                View saved benchmarks
              </a>
            </div>
            <div className="land-meta">
              <span>Units: mm · N · MPa</span>
              <span>·</span>
              <span>Exports: STEP · STL · PDF</span>
              <span>·</span>
              <span>Isolated local solver</span>
            </div>
          </div>

          <div className="land-visual" aria-label="Wall bracket optimization illustration">
            <div className="visual-top">
              <span>Wall bracket · 2000 N load</span>
              <span className="badge pass">Verified</span>
            </div>
            <svg className="bracket-hero-svg" viewBox="0 0 420 156" role="img" aria-label="Solid bracket compared to optimized bracket silhouette">
              {/* Original solid silhouette */}
              <g transform="translate(14, 18)">
                <text x="0" y="-4" className="svg-cap">Original · 242.6 g</text>
                <path d="M0 10h136v36h10v28h-10v36H0z" className="svg-solid" />
                <circle cx="16" cy="28" r="6" className="svg-hole" />
                <circle cx="16" cy="92" r="6" className="svg-hole" />
                <line x1="146" y1="60" x2="146" y2="92" className="svg-load" />
                <polygon points="146,98 141,89 151,89" className="svg-load-tip" />
              </g>

              {/* Flow arrow */}
              <path d="M180 78h26m0 0-7-6m7 6-7 6" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

              {/* Optimized truss silhouette (schematic) */}
              <g transform="translate(226, 18)">
                <text x="0" y="-4" className="svg-cap svg-cap-hi">Optimized · 97.6 g (−59.8%)</text>
                <path
                  d="M0 10h34l112 36v28L34 110H0V80l28-8 38-12-38-12L0 40z"
                  className="svg-opt"
                />
                <polygon points="32,26 108,52 32,54" className="svg-cut" />
                <polygon points="32,94 108,68 32,66" className="svg-cut" />
                <circle cx="16" cy="28" r="6" className="svg-hole" />
                <circle cx="16" cy="92" r="6" className="svg-hole" />
                <line x1="146" y1="60" x2="146" y2="92" className="svg-load" />
                <polygon points="146,98 141,89 151,89" className="svg-load-tip" />
              </g>
            </svg>
            <div className="visual-stats">
              <div>
                <span className="vs-lbl">Displacement</span>
                <strong>0.1873 mm</strong>
                <small>limit 0.200 mm</small>
              </div>
              <div>
                <span className="vs-lbl">Safety factor</span>
                <strong>4.81</strong>
                <small>thin plate: 1.72</small>
              </div>
              <div>
                <span className="vs-lbl">Mesh change</span>
                <strong>0.12%</strong>
                <small>limit &lt; 2.0%</small>
              </div>
            </div>
            <p className="visual-note">
              Schematic illustration paired with saved CalculiX C3D10 numbers from{' '}
              <code>benchmarks/RESULTS.md</code>.
            </p>
          </div>
        </section>

        {/* Quiet 3-stat strip */}
        <section className="land-strip" aria-label="Core engineering facts">
          <div className="strip-item">
            <strong>59.8%</strong>
            <span>Mass reduction on saved Wall bracket benchmark</span>
          </div>
          <div className="strip-item">
            <strong>0.07%</strong>
            <span>2D solver vs CalculiX solid gap on Wall bracket</span>
          </div>
          <div className="strip-item">
            <strong>2 separate solvers</strong>
            <span>Optimizer (Q4 FEM) never verifies its own output</span>
          </div>
        </section>

        {/* Pipeline */}
        <section id="how-it-works" className="land-section">
          <div className="section-head">
            <h3>How Machina works</h3>
            <span className="viz-sub">Six transparent stages from CAD upload to evidence report</span>
          </div>
          <div className="pipeline-grid">
            {STEPS.map((s) => (
              <div key={s.num} className="pipeline-step">
                <span className="pipeline-num">{s.num}</span>
                <strong>{s.title}</strong>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Benchmarks */}
        <section id="benchmarks" className="land-section">
          <div className="section-head">
            <h3>Saved benchmark evidence</h3>
            <span className="viz-sub">
              Independent CalculiX C3D10 verification results (<code>benchmarks/RESULTS.md</code>)
            </span>
          </div>
          <div className="bench-grid-3">
            {BENCHMARKS.map((b) => (
              <div key={b.key} className="land-bench-card">
                <div className="bench-result-head">
                  <strong>{b.name}</strong>
                  <span className={`badge ${b.status}`}>{b.label}</span>
                </div>
                <div className="bench-saving-row">
                  <span className="bench-big">{b.saving}</span>
                  <span className="mono muted-cell">{b.mass}</span>
                </div>
                <div className="mass-bar">
                  <span
                    className={b.status === 'fail' ? 'fail' : ''}
                    style={{ width: `${b.retainPct}%` }}
                  />
                </div>
                <div className="bench-stats-mini">
                  <span>{b.disp}</span>
                  <span>{b.sf}</span>
                </div>
                <p className="bench-note">{b.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Honest Scope */}
        <section id="scope" className="info-split">
          <div className="info-card">
            <h3>What it supports today</h3>
            <ul className="dot-list">
              <li className="dot-ok">
                <span>Single constant-thickness prismatic STEP solids (up to 20 MB)</span>
              </li>
              <li className="dot-ok">
                <span>In-plane static loading with bolt-hole supports and keep-solid/void regions</span>
              </li>
              <li className="dot-ok">
                <span>Raster manufacturing checks (connectivity, min wall, slot width, corner radius)</span>
              </li>
              <li className="dot-ok">
                <span>Live density preview, 3D deformed mesh compare, STEP, STL, and PDF exports</span>
              </li>
            </ul>
          </div>
          <div className="info-card">
            <h3>Honest prototype limits</h3>
            <ul className="dot-list">
              <li className="dot-muted">
                <span>Not checked: buckling, fatigue, vibration, bolted-joint contact, out-of-plane loads</span>
              </li>
              <li className="dot-warn">
                <span>Material table uses typical handbook figures — confirm against supplier datasheets</span>
              </li>
              <li className="dot-muted">
                <span>AI warm-start code exists in the repo, but no trained model is installed</span>
              </li>
              <li className="dot-warn">
                <span>Not a safety certification; no physical test or commercial-solver comparison yet</span>
              </li>
            </ul>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="land-cta-banner">
          <div>
            <h3>Ready to optimize your first part?</h3>
            <p>
              {user
                ? 'Jump straight into your dashboard or open the 3D workspace.'
                : 'Sign in or create an account to launch benchmarks and upload STEP parts.'}
            </p>
          </div>
          <div className="hero-cta-row">
            <Link
              href={user ? '/dashboard/' : '/register/'}
              className="button primary cta-solid land-cta"
            >
              {user ? 'Go to Dashboard' : 'Create account'}
            </Link>
            <Link
              href={user ? '/workspace/' : '/login/'}
              className="button ghost land-cta"
            >
              {user ? 'Open Workspace' : 'Sign in'}
            </Link>
          </div>
        </section>
      </main>

      <footer className="land-footer">
        <span>Machina · Team Dot Coder · Local 2.5D topology optimization prototype</span>
        <span>Not validated for production use</span>
      </footer>
    </div>
  )
}

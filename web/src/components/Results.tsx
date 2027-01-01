'use client'

import React from 'react'
import type { CheckItem, HistoryPoint, RunResult, VerifiedBlock } from '@/types/lwd'

const fmt = (v: unknown, d = 3) => (typeof v === 'number' ? v.toFixed(d) : String(v))

export function Convergence({ history }: { history: HistoryPoint[] }) {
  if (!history?.length) return null
  const W = 680
  const H = 104
  const values = history.map((h) => h.compliance)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const first = history[0].iteration
  const last = history[history.length - 1].iteration
  const x = (it: number) => 52 + ((it - first) / Math.max(last - first, 1)) * (W - 64)
  const y = (v: number) => 10 + (1 - (v - lo) / (hi - lo || 1)) * (H - 30)
  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="chart"
        role="img"
        aria-label="Optimization objective against iteration"
      >
        <line className="grid-line" x1="52" y1={y(hi)} x2={W - 12} y2={y(hi)} />
        <line className="grid-line" x1="52" y1={y(lo)} x2={W - 12} y2={y(lo)} />
        <polyline points={history.map((h) => `${x(h.iteration)},${y(h.compliance)}`).join(' ')} />
        <text x="4" y={y(hi) + 4}>
          {hi.toFixed(0)}
        </text>
        <text x="4" y={y(lo) + 4}>
          {lo.toFixed(0)}
        </text>
        <text x="52" y={H - 4}>
          iter {first}
        </text>
        <text x={W - 12} y={H - 4} textAnchor="end">
          iter {last} · objective (eroded-design compliance, N·mm)
        </text>
      </svg>
    </div>
  )
}

export function KpiSummary({ result }: { result: RunResult }) {
  if (!result.optimized || result.mass_saving == null) return null
  const origG = result.original.verified.mass_kg * 1000
  const optG = result.optimized.verified.mass_kg * 1000
  const disp = result.optimized.verified.max_displacement
  const dispLimit = Number(result.setup.max_displacement_mm)
  const sf = result.optimized.verified.safety_factor
  const sfLimit = Number(result.setup.safety_factor)
  const dispPct = dispLimit > 0 ? Math.min(100, (disp / dispLimit) * 100) : 0
  const sfPct = sfLimit > 0 ? Math.min(100, (sf / (sfLimit * 2)) * 100) : 0

  return (
    <div className="kpi-grid">
      <div className="kpi-card hero">
        <div className="kpi-label">CalculiX verified mass reduction</div>
        <p className="headline">{(result.mass_saving * 100).toFixed(1)}% lighter</p>
        <div className="kpi-sub">
          {origG.toFixed(1)} g → {optG.toFixed(1)} g
        </div>
      </div>
      <div className="kpi-card">
        <div className="kpi-label">Max displacement</div>
        <div className="kpi-value">{disp.toFixed(4)} mm</div>
        <div className="kpi-sub">limit {dispLimit} mm</div>
        <div className="meter">
          <span className={disp > dispLimit ? 'warn' : ''} style={{ width: `${dispPct}%` }} />
        </div>
      </div>
      <div className="kpi-card">
        <div className="kpi-label">Safety factor</div>
        <div className="kpi-value">{sf.toFixed(2)}</div>
        <div className="kpi-sub">min {sfLimit} (excl. BC)</div>
        <div className="meter">
          <span className={sf < sfLimit ? 'warn' : ''} style={{ width: `${sfPct}%` }} />
        </div>
      </div>
    </div>
  )
}

export function Comparison({ result }: { result: RunResult }) {
  const cols: Array<[string, VerifiedBlock, boolean]> = [
    ['Original solid', result.original.verified, false],
  ]
  if (result.optimized && result.thinned_plate) {
    cols.push(['Thinner plate, same mass', result.thinned_plate.verified, false])
    cols.push(['Optimized', result.optimized.verified, true])
  }
  const metrics: Array<[string, (r: VerifiedBlock) => string]> = [
    ['Mass (g)', (r) => fmt(r.mass_kg * 1000, 1)],
    ['Compliance (N mm)', (r) => fmt(r.compliance, 2)],
    ['Max disp. (mm)', (r) => fmt(r.max_displacement, 4)],
    ['von Mises (MPa)', (r) => fmt(r.max_von_mises, 1)],
    ['Peak VM (MPa)', (r) => fmt(r.max_von_mises_peak, 1)],
    ['Safety factor', (r) => fmt(r.safety_factor, 2)],
  ]
  return (
    <table className="compare">
      <thead>
        <tr>
          <th>CalculiX result</th>
          {cols.map(([label, , isOpt]) => (
            <th key={label} className={isOpt ? 'opt-col' : undefined}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {metrics.map(([name, get]) => (
          <tr key={name}>
            <td>{name}</td>
            {cols.map(([label, block, isOpt]) => (
              <td key={label} className={isOpt ? 'opt-col' : undefined}>
                {get(block)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CheckGroup({ title, items }: { title: string; items: CheckItem[] }) {
  if (!items.length) return null
  return (
    <div>
      <div className="section-label">{title}</div>
      <ul className="checks">
        {items.map((c) => (
          <li key={c.name}>
            <span className={`badge ${c.status.replace(' ', '-')}`}>{c.status}</span>
            <div>
              <strong>{c.name}</strong>
              {c.measured !== '-' && (
                <small>
                  {typeof c.measured === 'number' ? c.measured.toPrecision(3) : c.measured} (limit{' '}
                  {c.limit})
                </small>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Checks({ result }: { result: RunResult }) {
  const limits = result.limits || []
  const mfg = (result.checks || []).filter((c) => c.status !== 'not checked')
  const scope = (result.checks || []).filter((c) => c.status === 'not checked')
  return (
    <div className="column">
      <CheckGroup title="Structural & solver limits" items={limits} />
      <CheckGroup title="Manufacturing checks" items={mfg} />
      <CheckGroup title="Not checked (out of scope)" items={scope} />
    </div>
  )
}

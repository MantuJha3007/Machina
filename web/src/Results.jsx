import React from 'react'

const f = (v, d = 3) => (typeof v === 'number' ? v.toFixed(d) : v)

export function Convergence({ history }) {
  if (!history?.length) return null
  const W = 640
  const H = 110
  const values = history.map((h) => h.compliance)
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const first = history[0].iteration
  const last = history[history.length - 1].iteration
  const x = (it) => 46 + ((it - first) / Math.max(last - first, 1)) * (W - 56)
  const y = (v) => 8 + (1 - (v - lo) / (hi - lo || 1)) * (H - 28)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Optimization objective against iteration">
      <polyline points={history.map((h) => `${x(h.iteration)},${y(h.compliance)}`).join(' ')} />
      <text x="2" y={y(hi) + 4}>{hi.toFixed(0)}</text>
      <text x="2" y={y(lo) + 4}>{lo.toFixed(0)}</text>
      <text x="46" y={H - 4}>iteration {first}</text>
      <text x={W - 10} y={H - 4} textAnchor="end">
        iteration {last} | objective (eroded-design compliance, N mm)
      </text>
    </svg>
  )
}

export function Comparison({ result }) {
  const rows = [['Original solid', result.original.verified]]
  if (result.optimized) {
    rows.push(['Thinner plate, same mass', result.thinned_plate.verified])
    rows.push(['Optimized', result.optimized.verified])
  }
  const metrics = [
    ['Mass (g)', (r) => f(r.mass_kg * 1000, 1)],
    ['Compliance (N mm)', (r) => f(r.compliance, 2)],
    ['Max displacement (mm)', (r) => f(r.max_displacement, 4)],
    ['von Mises (MPa)', (r) => f(r.max_von_mises, 1)],
    ['von Mises peak (MPa)', (r) => f(r.max_von_mises_peak, 1)],
    ['Safety factor', (r) => f(r.safety_factor, 2)],
  ]
  return (
    <table className="compare">
      <thead><tr><th>CalculiX result</th>{rows.map(([n]) => <th key={n}>{n}</th>)}</tr></thead>
      <tbody>
        {metrics.map(([name, get]) => (
          <tr key={name}><td>{name}</td>{rows.map(([n, r]) => <td key={n}>{get(r)}</td>)}</tr>
        ))}
      </tbody>
    </table>
  )
}

export function Checks({ result }) {
  const items = [...(result.limits || []), ...(result.checks || [])]
  return (
    <ul className="checks">
      {items.map((c) => (
        <li key={c.name}>
          <span className={`badge ${c.status.replace(' ', '-')}`}>{c.status}</span>
          <div>
            <strong>{c.name}</strong>
            {c.measured !== '-' && (
              <small>{typeof c.measured === 'number' ? c.measured.toPrecision(3) : c.measured} (limit {c.limit})</small>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

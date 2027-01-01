import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'
import { densityColor, ramp, rampCss } from './colors.js'
import Viewer from './Viewer.jsx'
import { Checks, Comparison, Convergence } from './Results.jsx'

const FIELDS = {
  density: ['Material density', '', 'Where material is kept (grey), uncertain (amber) or a removal candidate (pink).'],
  energy: ['Strain energy density', 'N/mm²', 'High values carry load; this is why material stays there.'],
  von_mises: ['von Mises stress (2D model)', 'MPa', 'Element-centre stress from the plane-stress model.'],
  displacement: ['Displacement (2D model)', 'mm', 'Size of the displacement at each element.'],
  strain: ['Largest strain component', '', 'Largest absolute strain at each element centre.'],
}
const NUMBERS = [
  ['volume_fraction', 'Volume fraction to keep', 0.05],
  ['max_displacement_mm', 'Max displacement (mm)', 0.05],
  ['safety_factor', 'Safety factor', 0.5],
  ['min_wall_mm', 'Minimum wall (mm)', 0.5],
  ['tool_diameter_mm', 'Tool or kerf width (mm)', 0.5],
  ['min_radius_mm', 'Min inside radius (mm)', 0.5],
  ['element_size_mm', 'Element size (mm)', 0.25],
]
const ACTIVE = ['queued', 'running']

const blank = () => ({
  material: 'al6061t6', supports: [], loads: [], volume_fraction: 0.4, max_displacement_mm: 0.5,
  safety_factor: 2, min_wall_mm: 5, tool_diameter_mm: 3, min_radius_mm: 1.5, element_size_mm: 1,
  keep_solid: [], keep_void: [],
})

// Inputs are kept as typed and converted only when sent.
const toPayload = (s) => ({
  ...s,
  ...Object.fromEntries(NUMBERS.map(([k]) => [k, s[k] === '' ? null : Number(s[k])])),
  loads: s.loads.map((l) => ({ edges: l.edges, force: l.force.map(Number) })),
  ...Object.fromEntries(['keep_solid', 'keep_void'].map((k) => [k, s[k].map((r) =>
    ({ type: r.type, ...Object.fromEntries(Object.entries(r).filter(([n]) => n !== 'type').map(([n, v]) => [n, Number(v)])) }))])),
})

export default function App() {
  const [health, setHealth] = useState(null)
  const [materials, setMaterials] = useState({})
  const [history, setHistory] = useState([])
  const [project, setProject] = useState(null)
  const [geometry, setGeometry] = useState(null)
  const [settings, setSettings] = useState(null)
  const [selected, setSelected] = useState(null)
  const [run, setRun] = useState(null)
  const [fields, setFields] = useState({})
  const [meshes, setMeshes] = useState({})
  const [live, setLive] = useState(null)
  const [trace, setTrace] = useState([])
  const [view, setView] = useState('setup')
  const [field, setField] = useState('density')
  const [state, setState] = useState('optimized')
  const [removed, setRemoved] = useState(false)
  const [scale, setScale] = useState(50)
  const [wireframe, setWireframe] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const runRef = useRef(null)

  const fail = useCallback((e) => setError(e.message || String(e)), [])
  const refreshHistory = useCallback(() => api.runs().then(setHistory).catch(fail), [fail])

  useEffect(() => {
    api.health().then(setHealth).catch(fail)
    api.materials().then(setMaterials).catch(fail)
    refreshHistory()
  }, [fail, refreshHistory])

  const reset = () => {
    runRef.current = null
    setRun(null); setFields({}); setMeshes({}); setLive(null); setTrace([]); setSelected(null)
    setView('setup'); setError('')
  }

  const openGeometry = async (load) => {
    setBusy(true); setError('')
    try {
      const p = await api.createProject('Workspace')
      const geo = await load(p.id)
      reset()
      setProject(p.id); setGeometry(geo)
      setSettings(geo.default_setup ? { ...blank(), ...geo.default_setup } : blank())
    } catch (e) { fail(e) } finally { setBusy(false) }
  }

  const loadOutputs = useCallback(async (r) => {
    const out = {}
    const ms = {}
    out.baseline = await api.fields(r.id, 'baseline')
    ms.original = await api.mesh(r.id, 'original')
    if (r.result.optimized) {
      out.optimized = await api.fields(r.id, 'optimized')
      ms.optimized = await api.mesh(r.id, 'optimized')
    }
    const size = (m) => {
      let best = 0
      for (let i = 0; i < m.displacement.length; i += 3) {
        best = Math.max(best, Math.hypot(m.displacement[i], m.displacement[i + 1], m.displacement[i + 2]))
      }
      return best
    }
    ms.max = Math.max(size(ms.original), ms.optimized ? size(ms.optimized) : 0)
    if (runRef.current !== r.id) return
    setFields(out); setMeshes(ms); setLive(null)
    setTrace(r.result.optimization?.history || [])
    setView(r.result.optimized ? 'compare' : 'mesh')
    setState(r.result.optimized ? 'optimized' : 'baseline')
  }, [])

  // Poll the active run.
  const runId = run?.id
  const active = run && ACTIVE.includes(run.status)
  useEffect(() => {
    if (!runId || !active) return undefined
    let stop = false
    let grid = null
    let lastIteration = 0
    const tick = async () => {
      try {
        const r = await api.run(runId)
        if (stop || runRef.current !== runId) return
        const p = r.progress
        if (r.stage === 'optimize' && p?.iteration && p.iteration !== lastIteration) {
          if (p.iteration < lastIteration) setTrace([])
          lastIteration = p.iteration
          setTrace((t) => [...t, p])
          try {
            grid = grid || await api.grid(runId)
            const d = await api.fields(runId, 'live')
            if (!stop && d.density.length === grid.centres.length) {
              setLive({ ...grid, density: d.density })
              setView('field'); setField('density'); setState('optimized')
            }
          } catch { /* first density not written yet */ }
        }
        setRun(r)
        if (r.status === 'done') { await loadOutputs(r); refreshHistory() }
        else if (!ACTIVE.includes(r.status)) { setLive(null); setView('setup'); refreshHistory() }
        else if (!stop) setTimeout(tick, 800)
      } catch (e) {
        fail(e)
        if (!stop) setTimeout(tick, 3000)
      }
    }
    tick()
    return () => { stop = true }
  }, [runId, active, loadOutputs, refreshHistory, fail])

  const start = async (mode) => {
    setBusy(true); setError('')
    try {
      const setup = await api.saveSetup(project, geometry.id, toPayload(settings))
      const { id } = await api.startRun(project, setup.id, mode)
      runRef.current = id
      setFields({}); setMeshes({}); setLive(null); setTrace([]); setView('setup'); setSelected(null)
      setRun({ id, mode, status: 'queued', stage: 'queued' })
    } catch (e) { fail(e) } finally { setBusy(false) }
  }

  const reopen = async (id) => {
    setBusy(true); setError('')
    try {
      const [s, r] = await Promise.all([api.runSetup(id), api.run(id)])
      reset()
      runRef.current = id
      setProject(s.geometry.project_id); setGeometry(s.geometry)
      setSettings({ ...blank(), ...s.settings }); setRun(r)
      if (r.status === 'done') await loadOutputs(r)
    } catch (e) { fail(e) } finally { setBusy(false) }
  }

  const update = (patch) => setSettings((s) => ({ ...s, ...patch }))
  const toggleSupport = (id) => update({
    supports: settings.supports.includes(id) ? settings.supports.filter((e) => e !== id) : [...settings.supports, id],
    loads: settings.loads.map((l) => ({ ...l, edges: l.edges.filter((e) => e !== id) })).filter((l) => l.edges.length),
  })
  const addToLoad = (id, index) => {
    const loads = settings.loads.map((l) => ({ ...l, edges: l.edges.filter((e) => e !== id) }))
    if (index < loads.length) loads[index] = { ...loads[index], edges: [...loads[index].edges, id] }
    else loads.push({ edges: [id], force: [0, -1000] })
    update({ loads: loads.filter((l) => l.edges.length), supports: settings.supports.filter((e) => e !== id) })
  }

  const profile = geometry?.profile
  const data = live && state === 'optimized' ? live : fields[state]
  const shownField = live && state === 'optimized' ? 'density' : field
  const values = data?.[shownField]
  const maximum = useMemo(() => {
    const pool = shownField === 'density' ? [] : [fields.baseline?.[shownField], fields.optimized?.[shownField]]
    let best = 0
    pool.forEach((a) => a?.forEach((v) => { if (v > best) best = v }))
    return best || 1
  }, [fields, shownField])
  const colorOf = useCallback((v) => (shownField === 'density' ? densityColor(v) : ramp(v / maximum)),
    [shownField, maximum])
  const edge = profile?.edges.find((e) => e.id === selected)
  const result = run?.result
  const ready = settings && settings.supports.length > 0 && settings.loads.length > 0

  return (
    <div className="app">
      <header>
        <h1>Lightweight design workspace</h1>
        <span>Flat aluminium and steel parts · in-plane loads · mm, N, MPa</span>
        {health && (
          <span className={`pill ${health.calculix ? 'ok' : 'bad'}`}>
            {health.calculix ? 'CalculiX ready' : 'CalculiX unavailable: start Docker'}
          </span>
        )}
      </header>

      <aside className="left">
        <section>
          <h2>1. Geometry</h2>
          <div className="row">
            {[['cantilever', 'Cantilever'], ['bracket', 'Wall bracket'], ['robot_link', 'Robot link']].map(([key, label]) => (
              <button key={key} disabled={busy || active} onClick={() => openGeometry((p) => api.benchmark(p, key))}>{label}</button>
            ))}
          </div>
          <label className="file">
            Upload STEP
            <input type="file" accept=".step,.stp" disabled={busy || active} onChange={(e) => {
              const file = e.target.files[0]
              e.target.value = ''
              if (file) openGeometry((p) => api.upload(p, file))
            }} />
          </label>
          {profile && <small>{geometry.name}: thickness {profile.thickness.toFixed(2)} mm, {profile.edges.length} side faces</small>}
        </section>

        {settings && (
          <>
            <section>
              <h2>2. Material</h2>
              <select value={settings.material} onChange={(e) => update({ material: e.target.value })}>
                {Object.entries(materials).map(([k, m]) => <option key={k} value={k}>{m.name}</option>)}
              </select>
              {materials[settings.material] && (
                <small>
                  E {materials[settings.material].E} MPa · ν {materials[settings.material].nu} · ρ {materials[settings.material].density} kg/m³
                  · yield {materials[settings.material].yield} MPa. {materials[settings.material].source}.
                </small>
              )}
            </section>

            <section>
              <h2>3. Supports and loads</h2>
              <small>Click a side face in the viewport, or choose it here.</small>
              <select value={selected ?? ''} onChange={(e) => { setSelected(e.target.value === '' ? null : Number(e.target.value)); setView('setup') }}>
                <option value="">Select a face…</option>
                {profile.edges.map((e) => (
                  <option key={e.id} value={e.id}>
                    Face {e.id}: {e.kind}, {e.length.toFixed(0)} mm at ({e.points[0][0].toFixed(0)}, {e.points[0][1].toFixed(0)})
                  </option>
                ))}
              </select>
              {edge && (
                <div className="row">
                  <button onClick={() => toggleSupport(edge.id)}>
                    {settings.supports.includes(edge.id) ? 'Remove support' : 'Fix this face'}
                  </button>
                  {settings.loads.map((_, i) => <button key={i} onClick={() => addToLoad(edge.id, i)}>Add to load {i + 1}</button>)}
                  <button onClick={() => addToLoad(edge.id, settings.loads.length)}>New load here</button>
                </div>
              )}
              <p className="tag support">Fixed faces: {settings.supports.join(', ') || 'none'}</p>
              {settings.loads.map((load, i) => (
                <div className="load" key={i}>
                  <span className="tag load-tag">Load {i + 1} · faces {load.edges.join(', ')}</span>
                  {['Fx (N)', 'Fy (N)'].map((name, k) => (
                    <label key={name}>{name}
                      <input type="number" value={load.force[k]} onChange={(e) => update({
                        loads: settings.loads.map((l, j) => j === i ? { ...l, force: l.force.map((f, n) => n === k ? e.target.value : f) } : l),
                      })} />
                    </label>
                  ))}
                  <button title="Remove load" onClick={() => update({ loads: settings.loads.filter((_, j) => j !== i) })}>×</button>
                </div>
              ))}
            </section>

            <section>
              <h2>4. Limits and manufacturing</h2>
              <small>Method: waterjet, laser or 2.5-axis milling.</small>
              {NUMBERS.map(([key, label, step]) => (
                <label className="field" key={key}>{label}
                  <input type="number" step={step} value={settings[key]} onChange={(e) => update({ [key]: e.target.value })} />
                </label>
              ))}
              {['keep_solid', 'keep_void'].map((key) => (
                <div key={key}>
                  {settings[key].map((r, i) => (
                    <div className="load" key={i}>
                      <span className="tag">{key === 'keep_solid' ? 'Keep solid' : 'Keep empty'} circle</span>
                      {r.type === 'circle' && ['u', 'v', 'r'].map((n) => (
                        <label key={n}>{n}
                          <input type="number" value={r[n]} onChange={(e) => update({ [key]: settings[key].map((q, j) => j === i ? { ...q, [n]: e.target.value } : q) })} />
                        </label>
                      ))}
                      <button title="Remove region" onClick={() => update({ [key]: settings[key].filter((_, j) => j !== i) })}>×</button>
                    </div>
                  ))}
                  <button className="link" onClick={() => {
                    const [lo, hi] = profile.bounds
                    update({ [key]: [...settings[key], { type: 'circle', u: Math.round((lo[0] + hi[0]) / 2), v: Math.round((lo[1] + hi[1]) / 2), r: 8 }] })
                  }}>+ {key === 'keep_solid' ? 'keep-solid' : 'keep-empty'} region</button>
                </div>
              ))}
            </section>

            <section>
              <h2>5. Run</h2>
              {!ready && <small>Add at least one fixed face and one load.</small>}
              <div className="column">
                <button className="primary" disabled={!ready || busy || active} onClick={() => start('optimize')}>Optimize and verify</button>
                <button disabled={!ready || busy || active} onClick={() => start('baseline')}>Analyse solid part only</button>
                <button disabled={!ready || busy || active} onClick={() => start('search')} title="Runs several optimizations">Find lightest passing design</button>
                {health?.ai_model && (
                  <button disabled={!ready || busy || active} onClick={() => start('optimize_ai')}>Optimize with AI warm start (experimental)</button>
                )}
              </div>
            </section>
          </>
        )}

        {history.length > 0 && (
          <section>
            <h2>Previous runs</h2>
            <select value="" disabled={busy || active} onChange={(e) => e.target.value && reopen(Number(e.target.value))}>
              <option value="">Open a run…</option>
              {history.map((h) => <option key={h.id} value={h.id}>#{h.id} {h.geometry} · {h.mode} · {h.status}</option>)}
            </select>
          </section>
        )}
      </aside>

      <main>
        <nav>
          {[['setup', 'Setup', true], ['mesh', '3D mesh: original', meshes.original], ['field', 'Material and fields', fields.baseline || live],
            ['verified', '3D mesh: optimized', meshes.optimized], ['compare', 'Compare', meshes.optimized]].map(([key, label, enabled]) => (
            <button key={key} className={view === key ? 'on' : ''} disabled={!profile || !enabled} onClick={() => setView(key)}>{label}</button>
          ))}
        </nav>
        {view === 'field' && (
          <div className="toolbar">
            <select value={state} onChange={(e) => setState(e.target.value)}>
              <option value="baseline">Original part</option>
              <option value="optimized" disabled={!fields.optimized && !live}>Optimized</option>
            </select>
            <select value={shownField} disabled={Boolean(live)} onChange={(e) => setField(e.target.value)}>
              {Object.entries(FIELDS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <label><input type="checkbox" checked={removed} onChange={(e) => setRemoved(e.target.checked)} /> Hide removed material</label>
          </div>
        )}
        {['mesh', 'verified', 'compare'].includes(view) && (
          <div className="toolbar">
            <label>Deformation ×{scale}<input type="range" min="0" max="300" value={scale} onChange={(e) => setScale(Number(e.target.value))} /></label>
            <label><input type="checkbox" checked={wireframe} onChange={(e) => setWireframe(e.target.checked)} /> Mesh lines</label>
            <span>{view === 'compare' ? 'Left: original. Right: optimized. Same colour scale.' : 'CalculiX displacement'}</span>
          </div>
        )}
        <div className="viewport">
          <Viewer profile={profile} view={view} settings={settings} selected={selected} onPick={setSelected}
            fields={data} values={values} colorOf={colorOf} hideBelow={removed || (state === 'optimized' && shownField !== 'density') ? 0.5 : null}
            meshes={meshes} meshScale={scale} wireframe={wireframe} fitKey={geometry?.id} />
          {view === 'field' && values && (
            <div className="legend">
              <strong>{FIELDS[shownField][0]}{live ? ' (live, in progress)' : ''}</strong>
              {shownField === 'density'
                ? <span className="swatches"><i style={{ background: '#475369' }} />kept <i style={{ background: '#eba324' }} />uncertain <i style={{ background: '#eed1cc' }} />removal candidate</span>
                : <><div className="bar" style={{ background: rampCss }} /><span className="ends"><b>0</b><b>{maximum.toPrecision(3)} {FIELDS[shownField][1]}</b></span></>}
              <small>{FIELDS[shownField][2]}</small>
            </div>
          )}
          {['mesh', 'verified', 'compare'].includes(view) && meshes.max > 0 && (
            <div className="legend">
              <strong>Displacement, mm</strong>
              <div className="bar" style={{ background: rampCss }} />
              <span className="ends"><b>0</b><b>{meshes.max.toPrecision(3)}</b></span>
            </div>
          )}
        </div>
        <div className="bottom">
          {error && <div className="error" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
          {run && (
            <div className="status">
              <strong>Run #{run.id}</strong> {run.status}{active ? ` · ${run.stage}` : ''}
              {active && run.progress?.iteration ? ` · iteration ${run.progress.iteration}` : ''}
              {active && run.progress?.trial ? ` · trial ${run.progress.trial} of ${run.progress.of}` : ''}
              {active && <button onClick={() => api.cancel(run.id).catch(fail)}>Cancel</button>}
              {run.error && <span className="error-text">{run.error}</span>}
            </div>
          )}
          <Convergence history={trace} />
        </div>
      </main>

      <aside className="right">
        {!result && <p className="hint">Results appear here after a run. Every value is labelled by the solver that produced it.</p>}
        {result && (
          <>
            {result.status && (
              <div className={`verdict ${result.status.failed.length ? 'fail' : 'pass'}`}>
                <strong>{result.status.label}</strong>
                <span>{result.status.failed.join(', ') || 'All automated checks passed. Not a certification.'}</span>
              </div>
            )}
            {result.mass_saving != null && <p className="headline">{(result.mass_saving * 100).toFixed(1)}% lighter</p>}
            {result.warm_start && (
              <p><small>{result.warm_start.used
                ? 'Experimental: started from an AI prediction, then optimized and verified by the same physics as any run.'
                : 'AI warm start was not used (the models disagreed), so this is a normal run.'}</small></p>
            )}
            <Comparison result={result} />
            {result.search && (
              <p><small>Volume search: {result.search.trials.map((t) => `${t.volume_fraction.toFixed(2)} ${t.passed ? 'passed' : 'failed'}`).join(', ')}</small></p>
            )}
            {result.optimization && (
              <p><small>Predicted by the 2D model: compliance {result.optimization.compliance.toFixed(1)} N mm,
                {' '}{result.optimization.iterations} iterations, {result.optimization.converged ? 'converged' : 'NOT converged'}.
                The table above is the independent 3D result.</small></p>
            )}
            {result.optimized && <Checks result={result} />}
            <div className="column">
              <a className="button" href={`/api/runs/${run.id}/exports/pdf`}>Download PDF report</a>
              {result.optimized && (
                <>
                  <a className="button" href={`/api/runs/${run.id}/exports/step`}>Download STEP</a>
                  <a className="button" href={`/api/runs/${run.id}/exports/stl`}>Download STL</a>
                </>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

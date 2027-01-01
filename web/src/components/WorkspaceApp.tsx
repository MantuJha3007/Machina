'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/lib/api'
import { densityColor, ramp, rampCss } from '@/lib/colors'
import { Checks, Comparison, Convergence, KpiSummary } from '@/components/Results'
import type {
  AuthUser,
  FieldData,
  FieldKey,
  Geometry,
  HealthResponse,
  HistoryPoint,
  MaterialsMap,
  MeshesState,
  Run,
  RunSummary,
  Settings,
  ViewMode,
} from '@/types/lwd'

const Viewer = dynamic(() => import('@/components/Viewer'), {
  ssr: false,
  loading: () => <div className="empty">Loading 3D viewport…</div>,
})

const FIELDS: Record<FieldKey, [string, string, string]> = {
  density: [
    'Material density',
    '',
    'Where material is kept (slate), uncertain (amber) or a removal candidate (pink).',
  ],
  energy: [
    'Strain energy density',
    'N/mm²',
    'High values carry load; this is why material stays there.',
  ],
  von_mises: [
    'von Mises stress (2D model)',
    'MPa',
    'Element-centre stress from the plane-stress model.',
  ],
  displacement: [
    'Displacement (2D model)',
    'mm',
    'Size of the displacement at each element.',
  ],
  strain: [
    'Largest strain component',
    '',
    'Largest absolute strain at each element centre.',
  ],
}

const NUMBERS: Array<[keyof Settings, string, number]> = [
  ['volume_fraction', 'Volume fraction to keep', 0.05],
  ['max_displacement_mm', 'Max displacement (mm)', 0.05],
  ['safety_factor', 'Safety factor', 0.5],
  ['min_wall_mm', 'Minimum wall (mm)', 0.5],
  ['tool_diameter_mm', 'Tool or kerf width (mm)', 0.5],
  ['min_radius_mm', 'Min inside radius (mm)', 0.5],
  ['element_size_mm', 'Element size (mm)', 0.25],
]

const ACTIVE = ['queued', 'running']
const STAGES = ['mesh', 'baseline', 'optimize', 'rebuild', 'verify', 'checks']

const blank = (): Settings => ({
  material: 'al6061t6',
  supports: [],
  loads: [],
  volume_fraction: 0.4,
  max_displacement_mm: 0.5,
  safety_factor: 2,
  min_wall_mm: 5,
  tool_diameter_mm: 3,
  min_radius_mm: 1.5,
  element_size_mm: 1,
  keep_solid: [],
  keep_void: [],
})

const toPayload = (s: Settings): Settings => ({
  ...s,
  volume_fraction: s.volume_fraction === '' ? 0 : Number(s.volume_fraction),
  max_displacement_mm: s.max_displacement_mm === '' ? 0 : Number(s.max_displacement_mm),
  safety_factor: s.safety_factor === '' ? 0 : Number(s.safety_factor),
  min_wall_mm: s.min_wall_mm === '' ? 0 : Number(s.min_wall_mm),
  tool_diameter_mm: s.tool_diameter_mm === '' ? 0 : Number(s.tool_diameter_mm),
  min_radius_mm: s.min_radius_mm === '' ? 0 : Number(s.min_radius_mm),
  element_size_mm: s.element_size_mm === '' ? 0 : Number(s.element_size_mm),
  loads: s.loads.map((l) => ({
    edges: l.edges,
    force: [Number(l.force[0]), Number(l.force[1])] as [number, number],
  })),
  keep_solid: s.keep_solid.map((r) =>
    r.type === 'circle'
      ? { type: 'circle', u: Number(r.u), v: Number(r.v), r: Number(r.r) }
      : {
          type: 'rect',
          u0: Number(r.u0),
          v0: Number(r.v0),
          u1: Number(r.u1),
          v1: Number(r.v1),
        },
  ),
  keep_void: s.keep_void.map((r) =>
    r.type === 'circle'
      ? { type: 'circle', u: Number(r.u), v: Number(r.v), r: Number(r.r) }
      : {
          type: 'rect',
          u0: Number(r.u0),
          v0: Number(r.v0),
          u1: Number(r.u1),
          v1: Number(r.v1),
        },
  ),
})

export interface WorkspaceAppProps {
  initialRunId?: number | null
  initialBenchmark?: string | null
}

export default function WorkspaceApp({ initialRunId = null, initialBenchmark = null }: WorkspaceAppProps) {
  const router = useRouter()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [dark, setDark] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [materials, setMaterials] = useState<MaterialsMap>({})
  const [history, setHistory] = useState<RunSummary[]>([])
  const [project, setProject] = useState<number | null>(null)
  const [geometry, setGeometry] = useState<Geometry | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [trialInfo, setTrialInfo] = useState<{ trial: number; of: number } | null>(null)
  const [fields, setFields] = useState<{ baseline?: FieldData; optimized?: FieldData }>({})
  const [meshes, setMeshes] = useState<MeshesState>({})
  const [live, setLive] = useState<FieldData | null>(null)
  const [trace, setTrace] = useState<HistoryPoint[]>([])
  const [view, setView] = useState<ViewMode>('setup')
  const [field, setField] = useState<FieldKey>('density')
  const [state, setState] = useState<'baseline' | 'optimized'>('optimized')
  const [removed, setRemoved] = useState(false)
  const [scale, setScale] = useState(50)
  const [wireframe, setWireframe] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const runRef = useRef<number | null>(null)
  const bootRef = useRef(false)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
  }, [dark])

  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : String(e))
  }, [])
  const refreshHistory = useCallback(() => api.runs().then(setHistory).catch(fail), [fail])

  useEffect(() => {
    let mounted = true
    api
      .me()
      .then((res) => {
        if (!mounted) return
        setUser(res.user)
        setAuthReady(true)
        api.health().then(setHealth).catch(fail)
        api.materials().then(setMaterials).catch(fail)
        refreshHistory()
      })
      .catch(() => {
        if (mounted) router.replace('/login/')
      })
    return () => {
      mounted = false
    }
  }, [fail, refreshHistory, router])

  const reset = () => {
    runRef.current = null
    setRun(null)
    setTrialInfo(null)
    setFields({})
    setMeshes({})
    setLive(null)
    setTrace([])
    setSelected(null)
    setView('setup')
    setError('')
  }

  const openGeometry = async (load: (pid: number) => Promise<Geometry>) => {
    setBusy(true)
    setError('')
    try {
      const p = await api.createProject('Workspace')
      const geo = await load(p.id)
      reset()
      setProject(p.id)
      setGeometry(geo)
      setSettings(geo.default_setup ? { ...blank(), ...geo.default_setup } : blank())
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const loadOutputs = useCallback(async (r: Run) => {
    const out: { baseline?: FieldData; optimized?: FieldData } = {}
    const ms: MeshesState = {}
    out.baseline = await api.fields(r.id, 'baseline')
    ms.original = await api.mesh(r.id, 'original')
    if (r.result?.optimized) {
      out.optimized = await api.fields(r.id, 'optimized')
      ms.optimized = await api.mesh(r.id, 'optimized')
    }
    const size = (m: { displacement: number[] }) => {
      let best = 0
      for (let i = 0; i < m.displacement.length; i += 3) {
        best = Math.max(
          best,
          Math.hypot(m.displacement[i], m.displacement[i + 1], m.displacement[i + 2]),
        )
      }
      return best
    }
    ms.max = Math.max(size(ms.original), ms.optimized ? size(ms.optimized) : 0)
    if (runRef.current !== r.id) return
    setFields(out)
    setMeshes(ms)
    setLive(null)
    setTrace(r.result?.optimization?.history || [])
    setView(r.result?.optimized ? 'compare' : 'mesh')
    setState(r.result?.optimized ? 'optimized' : 'baseline')
  }, [])

  const runId = run?.id
  const active = Boolean(run && ACTIVE.includes(run.status))

  useEffect(() => {
    if (!runId || !active) return undefined
    let stop = false
    let grid: { centres: [number, number][]; h: number } | null = null
    let lastIteration = 0
    const tick = async () => {
      try {
        const r = await api.run(runId)
        if (stop || runRef.current !== runId) return
        const p = r.progress
        if (p?.trial && p?.of) {
          setTrialInfo({ trial: p.trial, of: p.of })
        }
        if (r.stage === 'optimize' && p?.iteration && p.iteration !== lastIteration) {
          if (p.iteration < lastIteration) setTrace([])
          lastIteration = p.iteration
          setTrace((t) => [...t, { iteration: p.iteration!, compliance: p.compliance ?? 0 }])
          try {
            grid = grid || (await api.grid(runId))
            const d = await api.fields(runId, 'live')
            if (!stop && d.density.length === grid.centres.length) {
              setLive({ ...grid, density: d.density })
              setView('field')
              setField('density')
              setState('optimized')
            }
          } catch {
            /* first density not written yet */
          }
        }
        setRun(r)
        if (r.status === 'done') {
          await loadOutputs(r)
          refreshHistory()
        } else if (!ACTIVE.includes(r.status)) {
          setLive(null)
          setView('setup')
          refreshHistory()
        } else if (!stop) {
          setTimeout(tick, 800)
        }
      } catch (e) {
        fail(e)
        if (!stop) setTimeout(tick, 3000)
      }
    }
    tick()
    return () => {
      stop = true
    }
  }, [runId, active, loadOutputs, refreshHistory, fail])

  const start = async (mode: string) => {
    if (!project || !geometry || !settings) return
    setBusy(true)
    setError('')
    try {
      const setup = await api.saveSetup(project, geometry.id, toPayload(settings))
      const { id } = await api.startRun(project, setup.id, mode)
      runRef.current = id
      setTrialInfo(null)
      setFields({})
      setMeshes({})
      setLive(null)
      setTrace([])
      setView('setup')
      setSelected(null)
      setRun({ id, mode, status: 'queued', stage: 'queued' })
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  const reopen = useCallback(async (id: number) => {
    setBusy(true)
    setError('')
    try {
      const [s, r] = await Promise.all([api.runSetup(id), api.run(id)])
      reset()
      runRef.current = id
      setProject(s.geometry.project_id)
      setGeometry(s.geometry)
      setSettings({ ...blank(), ...s.settings })
      setRun(r)
      if (r.status === 'done') await loadOutputs(r)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }, [fail, loadOutputs])

  useEffect(() => {
    if (!authReady || bootRef.current) return
    if (initialRunId) {
      bootRef.current = true
      reopen(initialRunId)
    } else if (initialBenchmark && ['cantilever', 'bracket', 'robot_link'].includes(initialBenchmark)) {
      bootRef.current = true
      openGeometry((p) => api.benchmark(p, initialBenchmark))
    }
  }, [authReady, initialRunId, initialBenchmark, reopen])

  const handleLogout = async () => {
    try {
      await api.logout()
    } finally {
      router.replace('/login/')
    }
  }

  const update = (patch: Partial<Settings>) =>
    setSettings((s) => (s ? { ...s, ...patch } : s))

  const toggleSupport = (id: number) => {
    if (!settings) return
    update({
      supports: settings.supports.includes(id)
        ? settings.supports.filter((e) => e !== id)
        : [...settings.supports, id],
      loads: settings.loads
        .map((l) => ({ ...l, edges: l.edges.filter((e) => e !== id) }))
        .filter((l) => l.edges.length),
    })
  }

  const addToLoad = (id: number, index: number) => {
    if (!settings) return
    const loads = settings.loads.map((l) => ({ ...l, edges: l.edges.filter((e) => e !== id) }))
    if (index < loads.length) loads[index] = { ...loads[index], edges: [...loads[index].edges, id] }
    else loads.push({ edges: [id], force: [0, -1000] })
    update({
      loads: loads.filter((l) => l.edges.length),
      supports: settings.supports.filter((e) => e !== id),
    })
  }

  const profile = geometry?.profile
  const data = live && state === 'optimized' ? live : fields[state]
  const shownField: FieldKey = live && state === 'optimized' ? 'density' : field
  const values = data?.[shownField]

  const maximum = useMemo(() => {
    const pool =
      shownField === 'density' ? [] : [fields.baseline?.[shownField], fields.optimized?.[shownField]]
    let best = 0
    pool.forEach((a) =>
      a?.forEach((v) => {
        if (v > best) best = v
      }),
    )
    return best || 1
  }, [fields, shownField])

  const colorOf = useCallback(
    (v: number) => (shownField === 'density' ? densityColor(v) : ramp(v / maximum)),
    [shownField, maximum],
  )

  const edge = profile?.edges.find((e) => e.id === selected)
  const result = run?.result
  const ready = Boolean(settings && settings.supports.length > 0 && settings.loads.length > 0)
  const activeStageIdx = run ? STAGES.indexOf(run.stage) : -1

  if (!authReady || !user) {
    return (
      <div className="empty" style={{ minHeight: '100vh' }}>
        <div className="empty-card">
          <h3>Machina Workspace</h3>
          <p>Checking session…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <header>
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            M
          </div>
          <h1>Machina</h1>
        </div>
        <nav className="nav-links" aria-label="Primary navigation">
          <Link href="/dashboard/" className="nav-link">
            Dashboard
          </Link>
          <Link href="/workspace/" className="nav-link active">
            Workspace
          </Link>
        </nav>
        <span className="subtitle">2.5D · mm, N, MPa</span>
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

      <aside className="left">
        <section className="card">
          <div className="card-head">
            <h2>
              <span className={`step-dot ${profile ? 'done' : ''}`}>{profile ? '✓' : '1'}</span>
              Geometry
            </h2>
            {profile && <span className="step-meta">{profile.edges.length} faces</span>}
          </div>
          <div className="bench-grid">
            {(
              [
                ['cantilever', 'Cantilever'],
                ['bracket', 'Wall bracket'],
                ['robot_link', 'Robot link'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={geometry?.name === key ? 'active-bench' : undefined}
                disabled={busy || active}
                onClick={() => openGeometry((p) => api.benchmark(p, key))}
              >
                {label}
              </button>
            ))}
          </div>
          <label
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              const f = e.dataTransfer.files?.[0]
              if (f && !busy && !active) openGeometry((p) => api.upload(p, f))
            }}
          >
            <span>Upload STEP</span>
            <span className="dz-sub">Drop .step / .stp (max 20 MB)</span>
            <input
              type="file"
              accept=".step,.stp"
              disabled={busy || active}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) openGeometry((p) => api.upload(p, file))
              }}
            />
          </label>
          {profile && (
            <small>
              <strong>{geometry?.name}</strong>: thickness {profile.thickness.toFixed(2)} mm,{' '}
              {profile.edges.length} side faces
            </small>
          )}
        </section>

        {settings && (
          <>
            <section className="card">
              <div className="card-head">
                <h2>
                  <span className="step-dot done">✓</span>
                  Material
                </h2>
              </div>
              <select
                value={settings.material}
                onChange={(e) => update({ material: e.target.value })}
              >
                {Object.entries(materials).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.name}
                  </option>
                ))}
              </select>
              {materials[settings.material] && (
                <>
                  <div className="mat-stats">
                    <span>
                      E <b>{materials[settings.material].E}</b> MPa
                    </span>
                    <span>
                      ν <b>{materials[settings.material].nu}</b>
                    </span>
                    <span>
                      ρ <b>{materials[settings.material].density}</b> kg/m³
                    </span>
                    <span>
                      σy <b>{materials[settings.material].yield}</b> MPa
                    </span>
                  </div>
                  <small className="caveat">{materials[settings.material].source}.</small>
                </>
              )}
            </section>

            <section className="card">
              <div className="card-head">
                <h2>
                  <span className={`step-dot ${ready ? 'done' : ''}`}>{ready ? '✓' : '3'}</span>
                  Supports & loads
                </h2>
              </div>
              <small>Click a side face in the viewport, or choose it here. Forces use local (U, V) axes.</small>
              <select
                value={selected ?? ''}
                onChange={(e) => {
                  setSelected(e.target.value === '' ? null : Number(e.target.value))
                  setView('setup')
                }}
              >
                <option value="">Select a face…</option>
                {profile?.edges.map((e) => (
                  <option key={e.id} value={e.id}>
                    Face {e.id}: {e.kind}, {e.length.toFixed(0)} mm at (
                    {e.points[0][0].toFixed(0)}, {e.points[0][1].toFixed(0)})
                  </option>
                ))}
              </select>
              {edge && (
                <div className="row">
                  <button type="button" onClick={() => toggleSupport(edge.id)}>
                    {settings.supports.includes(edge.id) ? 'Remove support' : 'Fix this face'}
                  </button>
                  {settings.loads.map((_, i) => (
                    <button key={i} type="button" onClick={() => addToLoad(edge.id, i)}>
                      Add to load {i + 1}
                    </button>
                  ))}
                  <button type="button" onClick={() => addToLoad(edge.id, settings.loads.length)}>
                    New load here
                  </button>
                </div>
              )}
              <p className="tag support">Fixed faces: {settings.supports.join(', ') || 'none'}</p>
              {settings.loads.map((load, i) => (
                <div className="load" key={i}>
                  <span className="tag load-tag">
                    Load {i + 1} · faces {load.edges.join(', ')}
                  </span>
                  {(['Fx (U, N)', 'Fy (V, N)'] as const).map((name, k) => (
                    <label key={name}>
                      {name}
                      <input
                        type="number"
                        value={load.force[k]}
                        onChange={(e) =>
                          update({
                            loads: settings.loads.map((l, j) =>
                              j === i
                                ? {
                                    ...l,
                                    force: l.force.map((f, n) =>
                                      n === k ? e.target.value : f,
                                    ) as [number | string, number | string],
                                  }
                                : l,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    className="icon-btn"
                    title="Remove load"
                    onClick={() =>
                      update({ loads: settings.loads.filter((_, j) => j !== i) })
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </section>

            <section className="card">
              <div className="card-head">
                <h2>
                  <span className="step-dot">4</span>
                  Limits & manufacturing
                </h2>
              </div>
              <small>Waterjet, laser, or 2.5-axis milling constraints.</small>
              {NUMBERS.map(([key, label, step]) => (
                <label className="field" key={String(key)}>
                  {label}
                  <input
                    type="number"
                    step={step}
                    value={settings[key] as number | string}
                    onChange={(e) => update({ [key]: e.target.value })}
                  />
                </label>
              ))}
              {(['keep_solid', 'keep_void'] as const).map((key) => (
                <div key={key} className="column">
                  {settings[key].map((r, i) => (
                    <div className="load" key={i}>
                      <span className="tag">
                        {key === 'keep_solid' ? 'Keep solid' : 'Keep empty'} circle
                      </span>
                      {r.type === 'circle' &&
                        (['u', 'v', 'r'] as const).map((n) => (
                          <label key={n}>
                            {n}
                            <input
                              type="number"
                              value={r[n]}
                              onChange={(e) =>
                                update({
                                  [key]: settings[key].map((q, j) =>
                                    j === i ? { ...q, [n]: e.target.value } : q,
                                  ),
                                })
                              }
                            />
                          </label>
                        ))}
                      <button
                        type="button"
                        className="icon-btn"
                        title="Remove region"
                        onClick={() =>
                          update({ [key]: settings[key].filter((_, j) => j !== i) })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      if (!profile) return
                      const [lo, hi] = profile.bounds
                      update({
                        [key]: [
                          ...settings[key],
                          {
                            type: 'circle',
                            u: Math.round((lo[0] + hi[0]) / 2),
                            v: Math.round((lo[1] + hi[1]) / 2),
                            r: 8,
                          },
                        ],
                      })
                    }}
                  >
                    + {key === 'keep_solid' ? 'keep-solid' : 'keep-empty'} region
                  </button>
                </div>
              ))}
            </section>

            <section className="card">
              <div className="card-head">
                <h2>
                  <span className="step-dot">5</span>
                  Run
                </h2>
              </div>
              {!ready && <small>Add at least one fixed face and one load.</small>}
              <div className="column">
                <button
                  type="button"
                  className="primary"
                  disabled={!ready || busy || active}
                  onClick={() => start('optimize')}
                >
                  Optimize and verify
                </button>
                <button
                  type="button"
                  disabled={!ready || busy || active}
                  onClick={() => start('baseline')}
                >
                  Analyse solid part only
                </button>
                <button
                  type="button"
                  disabled={!ready || busy || active}
                  onClick={() => start('search')}
                  title="Runs several optimizations"
                >
                  Find lightest passing design
                </button>
                {health?.ai_model && (
                  <button
                    type="button"
                    disabled={!ready || busy || active}
                    onClick={() => start('optimize_ai')}
                  >
                    Optimize with AI warm start (experimental)
                  </button>
                )}
              </div>
            </section>
          </>
        )}

        {history.length > 0 && (
          <section className="card">
            <div className="card-head">
              <h2>Previous runs</h2>
              <span className="step-meta">{history.length}</span>
            </div>
            <select
              value=""
              disabled={busy || active}
              onChange={(e) => e.target.value && reopen(Number(e.target.value))}
            >
              <option value="">Open a run…</option>
              {history.map((h) => (
                <option key={h.id} value={h.id}>
                  #{h.id} {h.geometry} · {h.mode} · {h.status}
                </option>
              ))}
            </select>
          </section>
        )}
      </aside>

      <main>
        <nav>
          {(
            [
              ['setup', 'Setup', true],
              ['mesh', '3D mesh: original', Boolean(meshes.original)],
              ['field', 'Material and fields', Boolean(fields.baseline || live)],
              ['verified', '3D mesh: optimized', Boolean(meshes.optimized)],
              ['compare', 'Compare', Boolean(meshes.optimized)],
            ] as Array<[ViewMode, string, boolean]>
          ).map(([key, label, enabled]) => (
            <button
              key={key}
              type="button"
              className={view === key ? 'on' : ''}
              disabled={!profile || !enabled}
              onClick={() => setView(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        {view === 'field' && (
          <div className="toolbar">
            <select
              value={state}
              onChange={(e) => setState(e.target.value as 'baseline' | 'optimized')}
            >
              <option value="baseline">Original part</option>
              <option value="optimized" disabled={!fields.optimized && !live}>
                Optimized
              </option>
            </select>
            <select
              value={shownField}
              disabled={Boolean(live)}
              onChange={(e) => setField(e.target.value as FieldKey)}
            >
              {Object.entries(FIELDS).map(([k, [label]]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <label>
              <input
                type="checkbox"
                checked={removed}
                onChange={(e) => setRemoved(e.target.checked)}
              />{' '}
              Hide removed material
            </label>
          </div>
        )}

        {['mesh', 'verified', 'compare'].includes(view) && (
          <div className="toolbar">
            <label>
              Deformation ×{scale}
              <input
                type="range"
                min="0"
                max="300"
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={wireframe}
                onChange={(e) => setWireframe(e.target.checked)}
              />{' '}
              Mesh lines
            </label>
            <span>
              {view === 'compare'
                ? 'Left: original. Right: optimized. Same colour scale.'
                : 'CalculiX displacement'}
            </span>
          </div>
        )}

        <div className="viewport">
          {active && run && (
            <div className="stage-overlay" aria-label="Pipeline stages">
              {STAGES.map((st, idx) => (
                <React.Fragment key={st}>
                  {idx > 0 && <span className="stage-sep">›</span>}
                  <span
                    className={`stage-chip ${
                      idx < activeStageIdx ? 'done' : idx === activeStageIdx ? 'active' : ''
                    }`}
                  >
                    {idx < activeStageIdx ? '✓ ' : ''}
                    {st}
                  </span>
                </React.Fragment>
              ))}
            </div>
          )}

          <Viewer
            profile={profile}
            view={view}
            settings={settings}
            selected={selected}
            onPick={setSelected}
            fields={data}
            values={values}
            colorOf={colorOf}
            hideBelow={
              removed || (state === 'optimized' && shownField !== 'density') ? 0.5 : null
            }
            meshes={meshes}
            meshScale={scale}
            wireframe={wireframe}
            fitKey={geometry?.id}
            dark={dark}
          />

          {view === 'field' && values && (
            <div className="legend">
              <strong>
                {FIELDS[shownField][0]}
                {live ? ' (live, in progress)' : ''}
              </strong>
              {shownField === 'density' ? (
                <span className="swatches">
                  <i style={{ background: '#475369' }} />
                  kept <i style={{ background: '#eba324' }} />
                  uncertain <i style={{ background: '#eed1cc' }} />
                  removal candidate
                </span>
              ) : (
                <>
                  <div className="bar" style={{ background: rampCss }} />
                  <span className="ends">
                    <b>0</b>
                    <b>
                      {maximum.toPrecision(3)} {FIELDS[shownField][1]}
                    </b>
                  </span>
                </>
              )}
              <small>{FIELDS[shownField][2]}</small>
            </div>
          )}

          {['mesh', 'verified', 'compare'].includes(view) && (meshes.max || 0) > 0 && (
            <div className="legend">
              <strong>Displacement, mm</strong>
              <div className="bar" style={{ background: rampCss }} />
              <span className="ends">
                <b>0</b>
                <b>{(meshes.max || 0).toPrecision(3)}</b>
              </span>
            </div>
          )}
        </div>

        <div className="bottom">
          {error && (
            <div className="error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')}>
                Dismiss
              </button>
            </div>
          )}
          {run && (
            <div className="status">
              <strong>Run #{run.id}</strong>
              <span>
                {run.status}
                {active ? ` · ${run.stage}` : ''}
                {active && run.progress?.iteration ? ` · iteration ${run.progress.iteration}` : ''}
                {active && (trialInfo || (run.progress?.trial && run.progress?.of))
                  ? ` · trial ${trialInfo?.trial ?? run.progress?.trial} of ${trialInfo?.of ?? run.progress?.of}`
                  : ''}
              </span>
              {active && (
                <button type="button" onClick={() => api.cancel(run.id).catch(fail)}>
                  Cancel
                </button>
              )}
              {run.error && <span className="error-text">{run.error}</span>}
            </div>
          )}
          <Convergence history={trace} />
        </div>
      </main>

      <aside className="right">
        {!result && (
          <div className="hint-card">
            Results appear here after a run completes. Every metric is explicitly labelled by the
            solver that produced it — 2D FEM for optimization and independent CalculiX 3D C3D10 for
            verification.
          </div>
        )}
        {result && (
          <>
            {result.status && (
              <div className={`verdict ${result.status.failed.length ? 'fail' : 'pass'}`}>
                <strong>{result.status.label}</strong>
                <span>
                  {result.status.failed.join(', ') ||
                    'All automated checks passed. Not a certification.'}
                </span>
              </div>
            )}
            <KpiSummary result={result} />
            {result.warm_start && (
              <p className="note-box">
                {result.warm_start.used
                  ? 'Experimental: started from an AI prediction, then optimized and verified by the same physics as any run.'
                  : 'AI warm start was not used (the models disagreed), so this is a normal run.'}
              </p>
            )}
            <Comparison result={result} />
            {result.search && (
              <p className="note-box">
                Volume search:{' '}
                {result.search.trials
                  .map(
                    (t) => `${t.volume_fraction.toFixed(2)} ${t.passed ? 'passed' : 'failed'}`,
                  )
                  .join(', ')}
              </p>
            )}
            {result.optimization && (
              <p className="note-box">
                Predicted by the 2D model: compliance {result.optimization.compliance.toFixed(1)}{' '}
                N mm, {result.optimization.iterations} iterations,{' '}
                {result.optimization.converged ? 'converged' : 'NOT converged'}. The table above is
                the independent 3D CalculiX result.
              </p>
            )}
            {result.optimized && <Checks result={result} />}
            <div className="export-row">
              <a className="button" href={`/api/runs/${run.id}/exports/pdf`}>
                Download PDF report
              </a>
              {result.optimized && (
                <>
                  <a className="button" href={`/api/runs/${run.id}/exports/step`}>
                    Download STEP
                  </a>
                  <a className="button" href={`/api/runs/${run.id}/exports/stl`}>
                    Download STL
                  </a>
                </>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

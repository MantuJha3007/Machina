'use client'

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { densityColor, ramp } from '@/lib/colors'
import type {
  CameraPreset,
  FieldData,
  LoadItem,
  MeshData,
  MeshesState,
  PartProfile,
  ProfileEdge,
  Settings,
  ViewMode,
} from '@/types/lwd'

const ROLE: Record<'none' | 'support' | 'load' | 'selected' | 'hover', string> = {
  none: '#8491a4',
  support: '#2563eb',
  load: '#ea580c',
  selected: '#a855f7',
  hover: '#eab308',
}

interface FitProps {
  bounds?: [[number, number], [number, number]]
  wide: boolean
  fitKey?: number | string
  preset: CameraPreset
  presetNonce: number
}

function Fit({ bounds, wide, fitKey, preset, presetNonce }: FitProps) {
  const { camera, size, controls } = useThree()
  useEffect(() => {
    if (!bounds) return
    const [lo, hi] = bounds
    const w = (hi[0] - lo[0]) * (wide ? 2.25 : 1)
    const h = hi[1] - lo[1]
    const cx = (lo[0] + hi[0]) / 2 + (wide ? (hi[0] - lo[0]) * 0.58 : 0)
    const cy = (lo[1] + hi[1]) / 2
    const pCam = camera as THREE.PerspectiveCamera
    const tan = Math.tan(((pCam.fov || 35) * Math.PI) / 360)
    const dist = 1.35 * Math.max(h / 2 / tan, w / 2 / tan / Math.max(size.width / size.height, 0.2))

    if (preset === 'iso') {
      camera.position.set(cx + dist * 0.35, cy - dist * 0.52, dist * 0.85)
    } else if (preset === 'front') {
      camera.position.set(cx, cy - dist * 0.95, dist * 0.16)
    } else {
      camera.position.set(cx, cy - dist * 0.12, dist)
    }
    camera.near = Math.max(0.01, dist / 100)
    camera.far = dist * 25
    camera.updateProjectionMatrix()
    if (controls && 'target' in controls && 'update' in controls) {
      const orbit = controls as unknown as { target: THREE.Vector3; update: () => void }
      orbit.target.set(cx, cy, 0)
      orbit.update()
    }
  }, [bounds, fitKey, wide, controls, size.width, size.height, camera, preset, presetNonce])
  return null
}

function Body({ profile, dark }: { profile: PartProfile; dark: boolean }) {
  const geometry = useMemo(() => {
    const path = <T extends THREE.Path>(loop: [number, number][], P: new () => T): T => {
      const p = new P()
      p.moveTo(loop[0][0], loop[0][1])
      loop.slice(1).forEach(([u, v]) => p.lineTo(u, v))
      p.closePath()
      return p
    }
    const shape = path(profile.loops[0], THREE.Shape)
    shape.holes.push(...profile.loops.slice(1).map((l) => path(l, THREE.Path)))
    return new THREE.ExtrudeGeometry(shape, { depth: profile.thickness, bevelEnabled: false })
  }, [profile])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        color={dark ? '#475569' : '#c3cad4'}
        metalness={dark ? 0.35 : 0.15}
        roughness={dark ? 0.55 : 0.72}
      />
    </mesh>
  )
}

function ReferenceGrid({ bounds, dark }: { bounds: [[number, number], [number, number]]; dark: boolean }) {
  const [lo, hi] = bounds
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], 100) * 3.5
  const cx = (lo[0] + hi[0]) / 2
  const cy = (lo[1] + hi[1]) / 2
  return (
    <gridHelper
      args={[span, 28, dark ? '#2a3647' : '#cbd5e1', dark ? '#1a2330' : '#dde4ed']}
      rotation={[Math.PI / 2, 0, 0]}
      position={[cx, cy, -0.5]}
    />
  )
}

function LocalTriad({ bounds }: { bounds: [[number, number], [number, number]] }) {
  const [lo, hi] = bounds
  const len = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.14
  const arrows = useMemo(() => {
    const origin = new THREE.Vector3(lo[0], lo[1], 0.2)
    return [
      new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), origin, len, 0xef4444, len * 0.22, len * 0.12),
      new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), origin, len, 0x22c55e, len * 0.22, len * 0.12),
      new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), origin, len * 0.85, 0x3b82f6, len * 0.2, len * 0.11),
    ]
  }, [lo, len])
  useEffect(
    () => () => {
      arrows.forEach((a) => {
        a.line.geometry.dispose()
        ;(a.line.material as THREE.Material).dispose()
        a.cone.geometry.dispose()
        ;(a.cone.material as THREE.Material).dispose()
      })
    },
    [arrows],
  )
  return (
    <group>
      {arrows.map((a, i) => (
        <primitive key={i} object={a} />
      ))}
    </group>
  )
}

interface SideFaceProps {
  edge: ProfileEdge
  thickness: number
  role: 'none' | 'support' | 'load' | 'selected' | 'hover'
  onPick: (id: number) => void
  onHover: (edge: ProfileEdge | null) => void
}

function SideFace({ edge, thickness, role, onPick, onHover }: SideFaceProps) {
  const geometry = useMemo(() => {
    const pos: number[] = []
    const pts = edge.points
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      const z0 = -0.15
      const z1 = thickness + 0.45
      pos.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    return g
  }, [edge, thickness])

  const lineObj = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints(
      edge.points.map(([u, v]) => new THREE.Vector3(u, v, thickness + 0.55)),
    )
    const m = new THREE.LineBasicMaterial({ color: ROLE[role] })
    return new THREE.Line(g, m)
  }, [edge, thickness, role])

  useEffect(
    () => () => {
      geometry.dispose()
      lineObj.geometry.dispose()
      ;(lineObj.material as THREE.Material).dispose()
    },
    [geometry, lineObj],
  )

  return (
    <group>
      <mesh
        geometry={geometry}
        onClick={(e) => {
          e.stopPropagation()
          onPick(edge.id)
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          onHover(edge)
        }}
        onPointerOut={() => onHover(null)}
      >
        <meshBasicMaterial color={ROLE[role]} side={THREE.DoubleSide} />
      </mesh>
      {role !== 'none' && <primitive object={lineObj} />}
    </group>
  )
}

function PickStrip({
  edge,
  thickness,
  width,
  onPick,
  onHover,
}: {
  edge: ProfileEdge
  thickness: number
  width: number
  onPick: (id: number) => void
  onHover: (edge: ProfileEdge | null) => void
}) {
  const segments = useMemo(
    () =>
      edge.points.slice(0, -1).map((a, i) => {
        const b = edge.points[i + 1]
        return {
          pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, thickness + 0.65] as [number, number, number],
          len: Math.hypot(b[0] - a[0], b[1] - a[1]),
          angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
        }
      }),
    [edge, thickness],
  )
  return (
    <>
      {segments.map((s, i) => (
        <mesh
          key={i}
          position={s.pos}
          rotation={[0, 0, s.angle]}
          onClick={(e) => {
            e.stopPropagation()
            onPick(edge.id)
          }}
          onPointerOver={(e) => {
            e.stopPropagation()
            onHover(edge)
          }}
          onPointerOut={() => onHover(null)}
        >
          <planeGeometry args={[s.len, width]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </>
  )
}

function Arrows({ profile, loads }: { profile: PartProfile; loads: LoadItem[] }) {
  const [lo, hi] = profile.bounds
  const length = 0.14 * Math.max(hi[0] - lo[0], hi[1] - lo[1])
  const helpers = useMemo(() => {
    const out: THREE.ArrowHelper[] = []
    loads.forEach((load) => {
      const edges = profile.edges.filter((e) => load.edges.includes(e.id))
      const dir = new THREE.Vector3(Number(load.force[0]) || 0, Number(load.force[1]) || 0, 0)
      if (!edges.length || dir.length() === 0) return
      dir.normalize()
      const pts = edges.flatMap((e) =>
        e.center ? [e.center] : [e.points[0], e.points[e.points.length - 1]],
      )
      const at = pts.reduce<[number, number]>(
        (s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length],
        [0, 0],
      )
      const origin = new THREE.Vector3(at[0], at[1], profile.thickness + 2.2)
      out.push(new THREE.ArrowHelper(dir, origin, length, 0xf97316, length * 0.3, length * 0.16))
    })
    return out
  }, [profile, loads, length])

  useEffect(
    () => () => {
      helpers.forEach((a) => {
        a.line.geometry.dispose()
        ;(a.line.material as THREE.Material).dispose()
        a.cone.geometry.dispose()
        ;(a.cone.material as THREE.Material).dispose()
      })
    },
    [helpers],
  )
  return (
    <>
      {helpers.map((h, i) => (
        <primitive key={i} object={h} />
      ))}
    </>
  )
}

function Elements({
  fields,
  values,
  colorOf,
  hideBelow,
  thickness,
  offset = 0,
}: {
  fields: FieldData
  values: number[]
  colorOf: (v: number) => [number, number, number]
  hideBelow: number | null
  thickness: number
  offset?: number
}) {
  const ref = useRef<THREE.InstancedMesh | null>(null)
  const count = fields.centres.length
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    fields.centres.forEach(([u, v], i) => {
      const hidden = hideBelow != null && fields.density && fields.density[i] < hideBelow
      m.makeScale(hidden ? 0 : fields.h, hidden ? 0 : fields.h, hidden ? 0 : thickness)
      m.setPosition(u + offset, v, thickness / 2)
      mesh.setMatrixAt(i, m)
      const rgb = colorOf(values[i])
      c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace)
      mesh.setColorAt(i, c)
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [fields, values, colorOf, hideBelow, thickness, offset])
  return (
    <instancedMesh key={count} ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial />
    </instancedMesh>
  )
}

function ResultMesh({
  data,
  max,
  scale,
  wireframe,
  offset = 0,
  dark,
}: {
  data: MeshData
  max: number
  scale: number
  wireframe: boolean
  offset?: number
  dark: boolean
}) {
  const geometry = useMemo(() => {
    const pos = new Float32Array(data.positions.length)
    const col = new Float32Array(data.positions.length)
    const c = new THREE.Color()
    const denom = max || 1
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) pos[i + k] = data.positions[i + k] + scale * data.displacement[i + k]
      const d = Math.hypot(data.displacement[i], data.displacement[i + 1], data.displacement[i + 2])
      const rgb = ramp(d / denom)
      c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace)
      col.set([c.r, c.g, c.b], i)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setIndex(data.indices)
    return g
  }, [data, max, scale])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <group position={[offset, 0, 0]}>
      <mesh geometry={geometry}>
        <meshBasicMaterial vertexColors side={THREE.DoubleSide} />
      </mesh>
      {wireframe && (
        <mesh geometry={geometry}>
          <meshBasicMaterial
            color={dark ? '#e2e8f0' : '#1b2430'}
            wireframe
            transparent
            opacity={dark ? 0.16 : 0.24}
          />
        </mesh>
      )}
    </group>
  )
}

export interface ViewerProps {
  profile?: PartProfile
  view: ViewMode
  settings: Settings | null
  selected: number | null
  onPick: (id: number) => void
  fields?: FieldData
  values?: number[]
  colorOf: (v: number) => [number, number, number]
  hideBelow: number | null
  meshes: MeshesState
  meshScale: number
  wireframe: boolean
  fitKey?: number | string
  dark: boolean
}

export default function Viewer({
  profile,
  view,
  settings,
  selected,
  onPick,
  fields,
  values,
  colorOf,
  hideBelow,
  meshes,
  meshScale,
  wireframe,
  fitKey,
  dark,
}: ViewerProps) {
  const [hovered, setHovered] = useState<ProfileEdge | null>(null)
  const [preset, setPreset] = useState<CameraPreset>('top')
  const [presetNonce, setPresetNonce] = useState(0)

  if (!profile) {
    return (
      <div className="empty">
        <div className="empty-card">
          <h3>Machina 3D Workspace</h3>
          <p>
            Select a built-in benchmark part or upload a constant-thickness STEP file on the left to
            inspect geometry, set supports and loads, and run topology optimization.
          </p>
        </div>
      </div>
    )
  }

  const [lo, hi] = profile.bounds
  const gap = (hi[0] - lo[0]) * 1.15
  const wide = view === 'compare'
  const pickWidth = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.02
  const maxDisp = meshes.max || 1

  const role = (id: number): 'none' | 'support' | 'load' | 'selected' | 'hover' => {
    if (selected === id) return 'selected'
    if (settings?.supports.includes(id)) return 'support'
    if (settings?.loads.some((l) => l.edges.includes(id))) return 'load'
    if (hovered?.id === id) return 'hover'
    return 'none'
  }

  const applyPreset = (p: CameraPreset) => {
    setPreset(p)
    setPresetNonce((n) => n + 1)
  }

  return (
    <>
      <div className="cam-bar" aria-label="Camera presets">
        {(['top', 'front', 'iso', 'fit'] as CameraPreset[]).map((p) => (
          <button key={p} type="button" onClick={() => applyPreset(p === 'fit' ? 'top' : p)}>
            {p.toUpperCase()}
          </button>
        ))}
      </div>
      {view === 'setup' && hovered && (
        <div className="hover-tip">
          Face {hovered.id} · {hovered.kind} · {hovered.length.toFixed(1)} mm
        </div>
      )}
      {view === 'setup' && (
        <div className="triad-badge" title="Part-local axes used for Fx, Fy loads">
          <span className="triad-u">U</span>
          <span className="triad-v">V</span>
          <span className="triad-w">W</span>
        </div>
      )}
      <Canvas camera={{ fov: 35 }} dpr={[1, 2]} gl={{ preserveDrawingBuffer: true }}>
        <color attach="background" args={[dark ? '#0a0e13' : '#eef2f6']} />
        <ambientLight intensity={dark ? 1.15 : 1.4} />
        <directionalLight position={[120, -200, 420]} intensity={dark ? 1.35 : 1.1} />
        <directionalLight position={[-120, 200, -150]} intensity={dark ? 0.45 : 0.2} />
        {view === 'setup' && (
          <>
            <ReferenceGrid bounds={profile.bounds} dark={dark} />
            <Body profile={profile} dark={dark} />
            <LocalTriad bounds={profile.bounds} />
            {profile.edges.map((e) => (
              <React.Fragment key={e.id}>
                <SideFace
                  edge={e}
                  thickness={profile.thickness}
                  role={role(e.id)}
                  onPick={onPick}
                  onHover={setHovered}
                />
                <PickStrip
                  edge={e}
                  thickness={profile.thickness}
                  width={pickWidth}
                  onPick={onPick}
                  onHover={setHovered}
                />
              </React.Fragment>
            ))}
            {settings && <Arrows profile={profile} loads={settings.loads} />}
          </>
        )}
        {view === 'field' && fields && values && (
          <Elements
            fields={fields}
            values={values}
            colorOf={colorOf}
            hideBelow={hideBelow}
            thickness={profile.thickness}
          />
        )}
        {view === 'verified' && meshes.optimized && (
          <ResultMesh
            data={meshes.optimized}
            max={maxDisp}
            scale={meshScale}
            wireframe={wireframe}
            dark={dark}
          />
        )}
        {view === 'mesh' && meshes.original && (
          <ResultMesh
            data={meshes.original}
            max={maxDisp}
            scale={meshScale}
            wireframe={wireframe}
            dark={dark}
          />
        )}
        {view === 'compare' && meshes.original && meshes.optimized && (
          <>
            <ResultMesh
              data={meshes.original}
              max={maxDisp}
              scale={meshScale}
              wireframe={wireframe}
              dark={dark}
            />
            <ResultMesh
              data={meshes.optimized}
              max={maxDisp}
              scale={meshScale}
              wireframe={wireframe}
              offset={gap}
              dark={dark}
            />
          </>
        )}
        <OrbitControls makeDefault enableDamping={false} />
        <Fit
          bounds={profile.bounds}
          wide={wide}
          fitKey={fitKey}
          preset={preset}
          presetNonce={presetNonce}
        />
      </Canvas>
    </>
  )
}

export { densityColor }

import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { densityColor, ramp } from './colors.js'

const ROLE = { none: '#9aa4b2', support: '#1d6fd8', load: '#e0701a', selected: '#9b2fd0' }

function Fit({ bounds, wide, fitKey }) {
  const { camera, size, controls } = useThree()
  useEffect(() => {
    if (!bounds) return
    const [lo, hi] = bounds
    const w = (hi[0] - lo[0]) * (wide ? 2.25 : 1)
    const h = hi[1] - lo[1]
    const cx = (lo[0] + hi[0]) / 2 + (wide ? (hi[0] - lo[0]) * 0.58 : 0)
    const cy = (lo[1] + hi[1]) / 2
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const dist = 1.35 * Math.max(h / 2 / tan, w / 2 / tan / (size.width / size.height))
    camera.position.set(cx, cy - dist * 0.18, dist)
    camera.near = dist / 100
    camera.far = dist * 20
    camera.updateProjectionMatrix()
    if (controls) { controls.target.set(cx, cy, 0); controls.update() }
    // Re-frame only when the part or layout changes, not on every data update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, wide, controls, size.width, size.height])
  return null
}

function Body({ profile }) {
  const geometry = useMemo(() => {
    const path = (loop, P) => {
      const p = new P()
      p.moveTo(loop[0][0], loop[0][1])
      loop.slice(1).forEach(([u, v]) => p.lineTo(u, v))
      p.closePath()
      return p
    }
    const shape = path(profile.loops[0], THREE.Shape)
    shape.holes = profile.loops.slice(1).map((l) => path(l, THREE.Path))
    return new THREE.ExtrudeGeometry(shape, { depth: profile.thickness, bevelEnabled: false })
  }, [profile])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#c3cad4" metalness={0.15} roughness={0.75} />
    </mesh>
  )
}

function SideFace({ edge, thickness, role, onPick }) {
  const geometry = useMemo(() => {
    const pos = []
    const pts = edge.points
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      const z0 = -0.15
      const z1 = thickness + 0.4
      pos.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    return g
  }, [edge, thickness])
  const line = useMemo(() => new THREE.BufferGeometry().setFromPoints(
    edge.points.map(([u, v]) => new THREE.Vector3(u, v, thickness + 0.5))), [edge, thickness])
  return (
    <group>
      <mesh geometry={geometry} onClick={(e) => { e.stopPropagation(); onPick(edge.id) }}>
        <meshBasicMaterial color={ROLE[role]} side={THREE.DoubleSide} />
      </mesh>
      {role !== 'none' && (
        <line geometry={line}><lineBasicMaterial color={ROLE[role]} /></line>
      )}
    </group>
  )
}

// A wider invisible strip makes thin side faces easy to click when viewed head-on.
function PickStrip({ edge, thickness, width, onPick }) {
  const segments = useMemo(() => edge.points.slice(0, -1).map((a, i) => {
    const b = edge.points[i + 1]
    return {
      pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, thickness + 0.6],
      len: Math.hypot(b[0] - a[0], b[1] - a[1]),
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
    }
  }), [edge, thickness])
  return segments.map((s, i) => (
    <mesh key={i} position={s.pos} rotation={[0, 0, s.angle]}
      onClick={(e) => { e.stopPropagation(); onPick(edge.id) }}>
      <planeGeometry args={[s.len, width]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  ))
}

function Arrows({ profile, loads }) {
  const [lo, hi] = profile.bounds
  const length = 0.14 * Math.max(hi[0] - lo[0], hi[1] - lo[1])
  return loads.map((load, i) => {
    const edges = profile.edges.filter((e) => load.edges.includes(e.id))
    const dir = new THREE.Vector3(Number(load.force[0]) || 0, Number(load.force[1]) || 0, 0)
    if (!edges.length || dir.length() === 0) return null
    dir.normalize()
    const pts = edges.flatMap((e) => (e.center ? [e.center] : [e.points[0], e.points[e.points.length - 1]]))
    const at = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
    const origin = new THREE.Vector3(at[0], at[1], profile.thickness + 2)
    return <arrowHelper key={`${i}-${dir.x}-${dir.y}`} args={[dir, origin, length, '#c2560c', length * 0.3, length * 0.16]} />
  })
}

function Elements({ fields, values, colorOf, hideBelow, thickness, offset = 0 }) {
  const ref = useRef()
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
      c.setRGB(...colorOf(values[i]), THREE.SRGBColorSpace)
      mesh.setColorAt(i, c)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
  }, [fields, values, colorOf, hideBelow, thickness, offset])
  return (
    <instancedMesh key={count} ref={ref} args={[null, null, count]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial />
    </instancedMesh>
  )
}

function ResultMesh({ data, max, scale, wireframe, offset = 0 }) {
  const geometry = useMemo(() => {
    const pos = new Float32Array(data.positions.length)
    const col = new Float32Array(data.positions.length)
    const c = new THREE.Color()
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) pos[i + k] = data.positions[i + k] + scale * data.displacement[i + k]
      const d = Math.hypot(data.displacement[i], data.displacement[i + 1], data.displacement[i + 2])
      c.setRGB(...ramp(d / max), THREE.SRGBColorSpace)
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
      <mesh geometry={geometry}><meshBasicMaterial vertexColors side={THREE.DoubleSide} /></mesh>
      {wireframe && (
        <mesh geometry={geometry}><meshBasicMaterial color="#1b2430" wireframe transparent opacity={0.25} /></mesh>
      )}
    </group>
  )
}

export default function Viewer({ profile, view, settings, selected, onPick, fields, values, colorOf,
  hideBelow, meshes, meshScale, wireframe, fitKey }) {
  if (!profile) return <div className="empty">Choose a benchmark part or upload a STEP file to begin.</div>
  const [lo, hi] = profile.bounds
  const gap = (hi[0] - lo[0]) * 1.15
  const wide = view === 'compare'
  const role = (id) => {
    if (selected === id) return 'selected'
    if (settings?.supports.includes(id)) return 'support'
    if (settings?.loads.some((l) => l.edges.includes(id))) return 'load'
    return 'none'
  }
  const pickWidth = Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.02
  return (
    <Canvas camera={{ fov: 35 }} dpr={[1, 2]} gl={{ preserveDrawingBuffer: true }}>
      <color attach="background" args={['#f4f6f8']} />
      <ambientLight intensity={1.4} />
      <directionalLight position={[100, -200, 400]} intensity={1.1} />
      {view === 'setup' && (
        <>
          <Body profile={profile} />
          {profile.edges.map((e) => (
            <React.Fragment key={e.id}>
              <SideFace edge={e} thickness={profile.thickness} role={role(e.id)} onPick={onPick} />
              <PickStrip edge={e} thickness={profile.thickness} width={pickWidth} onPick={onPick} />
            </React.Fragment>
          ))}
          {settings && <Arrows profile={profile} loads={settings.loads} />}
        </>
      )}
      {view === 'field' && fields && values && (
        <Elements fields={fields} values={values} colorOf={colorOf} hideBelow={hideBelow} thickness={profile.thickness} />
      )}
      {view === 'verified' && meshes?.optimized && (
        <ResultMesh data={meshes.optimized} max={meshes.max} scale={meshScale} wireframe={wireframe} />
      )}
      {view === 'mesh' && meshes?.original && (
        <ResultMesh data={meshes.original} max={meshes.max} scale={meshScale} wireframe={wireframe} />
      )}
      {view === 'compare' && meshes?.original && meshes?.optimized && (
        <>
          <ResultMesh data={meshes.original} max={meshes.max} scale={meshScale} wireframe={wireframe} />
          <ResultMesh data={meshes.optimized} max={meshes.max} scale={meshScale} wireframe={wireframe} offset={gap} />
        </>
      )}
      <OrbitControls makeDefault enableDamping={false} />
      <Fit bounds={profile.bounds} wide={wide} fitKey={fitKey} />
    </Canvas>
  )
}

export { densityColor }

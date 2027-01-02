'use client'

import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import Link from 'next/link'
import React, { useEffect, useRef, useState } from 'react'
import { api } from '@/lib/api'
import type { AuthUser } from '@/types/lwd'
import './landing.css'

gsap.registerPlugin(ScrollTrigger, SplitText)

const STAGES = [
  {
    num: '01',
    title: 'Import STEP',
    io: 'STEP <= 20 MB',
    desc: 'Upload a constant-thickness prismatic STEP solid. Outer boundary, interior holes, thickness, and the local (U, V, W) part frame are extracted automatically.',
  },
  {
    num: '02',
    title: 'Loads & Limits',
    io: 'N · mm · SF',
    desc: 'Pick a material, constrain bolt holes or edges, assign in-plane loads [Fx, Fy], and lock keep-solid or keep-void zones with displacement and minimum-wall limits.',
  },
  {
    num: '03',
    title: 'Dual Baseline',
    io: 'Q4 + C3D10',
    desc: 'Our plane-stress Q4 FEM solver checks the unedited solid alongside an independent 3D Netgen + CalculiX quadratic tetrahedral baseline before removing a single gram.',
  },
  {
    num: '04',
    title: 'SIMP Optimize',
    io: 'Eroded / Dilated',
    desc: 'Robust eroded/dilated density projection with boundary padding and Optimality Criteria updates carves low-stress material while respecting tool and wall thresholds.',
  },
  {
    num: '05',
    title: 'CAD Rebuild',
    io: 'STEP · STL',
    desc: 'The 0.5 density contour is smoothed, extruded, and intersected with your original STEP solid so mounting faces, bolt holes, and part thickness stay exact.',
  },
  {
    num: '06',
    title: 'Verify & Report',
    io: '0.65x Mesh · PDF',
    desc: 'CalculiX independently re-solves the rebuilt CAD on coarse, refined (0.65x), and equal-mass thin-plate meshes, issuing pass/fail verdicts and a PDF evidence report.',
  },
]

interface BenchRow {
  part: string
  mass: string
  compliance: string
  disp: string
  stress: string
  sf: string
  isOpt?: boolean
}

interface BenchmarkCase {
  key: 'bracket' | 'robot_link' | 'cantilever'
  index: string
  name: string
  dims: string
  load: string
  saving: string
  retainPct: number
  status: 'pass' | 'fail'
  verdict: string
  gapNote: string
  summary: string
  rows: BenchRow[]
}

// Saved metrics verbatim from benchmarks/RESULTS.md (CalculiX 3D C3D10).
const BENCHMARKS: BenchmarkCase[] = [
  {
    key: 'bracket',
    index: '01',
    name: 'Wall bracket',
    dims: '150 x 100 x 6 mm',
    load: '2000 N',
    saving: '-59.8%',
    retainPct: 40.2,
    status: 'pass',
    verdict: 'Independently verified',
    gapNote: '2D Q4 vs CalculiX solid displacement: 0.07% apart · 248 iters · 89 s total',
    summary:
      'At identical 97.6 g mass, a thinner flat plate deflects 0.2338 mm (fails the 0.200 mm limit) with SF 1.72 — topology shaping holds 0.1873 mm and SF 4.81.',
    rows: [
      { part: 'Original solid', mass: '242.6 g', compliance: '184.20 N mm', disp: '0.0940 mm', stress: '64.6 MPa', sf: '4.27' },
      { part: 'Thinner plate, same mass', mass: '97.6 g', compliance: '458.19 N mm', disp: '0.2338 mm', stress: '160.5 MPa', sf: '1.72' },
      { part: 'Optimized', mass: '97.6 g', compliance: '370.72 N mm', disp: '0.1873 mm', stress: '57.4 MPa', sf: '4.81', isOpt: true },
    ],
  },
  {
    key: 'robot_link',
    index: '02',
    name: 'Robot link',
    dims: '180 x 60 x 8 mm',
    load: '800 N',
    saving: '-44.4%',
    retainPct: 55.6,
    status: 'pass',
    verdict: 'Independently verified',
    gapNote: '2D Q4 vs CalculiX solid displacement: 2.27% apart · 223 iters · 49 s total',
    summary:
      'Mesh-refinement displacement change stays at 0.12% (limit < 2.0%) with zero thin-wall or corner-radius violations across the rebuilt STEP solid.',
    rows: [
      { part: 'Original solid', mass: '200.3 g', compliance: '63.27 N mm', disp: '0.1036 mm', stress: '22.9 MPa', sf: '12.03' },
      { part: 'Thinner plate, same mass', mass: '111.5 g', compliance: '113.61 N mm', disp: '0.1860 mm', stress: '41.2 MPa', sf: '6.70' },
      { part: 'Optimized', mass: '111.4 g', compliance: '89.44 N mm', disp: '0.1319 mm', stress: '29.7 MPa', sf: '9.30', isOpt: true },
    ],
  },
  {
    key: 'cantilever',
    index: '03',
    name: 'Cantilever beam',
    dims: '200 x 20 x 10 mm',
    load: '100 N',
    saving: '-48.2%',
    retainPct: 51.8,
    status: 'fail',
    verdict: 'Checks failed (Min wall width)',
    gapNote: '2D Q4 vs CalculiX solid: 0.36% apart · 2D vs Timoshenko beam theory: 0.06%',
    summary:
      'Displacement (1.0011 mm / 1.5 mm) and safety factor (3.72) pass, but the raster manufacturing check honestly flags 18 thin-wall regions under the 4.0 mm limit.',
    rows: [
      { part: 'Original solid', mass: '108.0 g', compliance: '58.17 N mm', disp: '0.5833 mm', stress: '28.2 MPa', sf: '9.79' },
      { part: 'Thinner plate, same mass', mass: '56.0 g', compliance: '112.35 N mm', disp: '1.1267 mm', stress: '55.3 MPa', sf: '4.99' },
      { part: 'Optimized', mass: '56.0 g', compliance: '100.00 N mm', disp: '1.0011 mm', stress: '74.2 MPa', sf: '3.72', isOpt: true },
    ],
  },
]

function CurtainText({ text }: { text: string }) {
  return (
    <span className="nmo-curtain-label" data-text={text}>
      <span>{text}</span>
    </span>
  )
}

function MachinaMark() {
  return (
    <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden="true">
      <circle cx="7" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="19" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="7" cy="9" r="1.6" fill="currentColor" />
      <circle cx="19" cy="9" r="1.6" fill="currentColor" />
    </svg>
  )
}

/** Precision schematic CAD SVG for the three saved benchmarks (original or optimized). */
function PartBlueprintSvg({
  part,
  mode,
}: {
  part: BenchmarkCase['key']
  mode: 'original' | 'optimized'
}) {
  return (
    <svg
      className="nmo-bench-svg"
      viewBox="0 0 420 172"
      role="img"
      aria-label={`${part} ${mode} schematic geometry`}
    >
      {/* Subtle architectural blueprint grid */}
      <defs>
        <pattern id={`grid-${part}-${mode}`} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#dce1f4" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="420" height="172" rx="14" fill="#f5f7fd" />
      <rect width="420" height="172" rx="14" fill={`url(#grid-${part}-${mode})`} />

      {part === 'bracket' && (
        <g transform="translate(54, 22)">
          {/* Fixed wall hatch on left */}
          <line x1="0" y1="0" x2="0" y2="124" stroke="#484e68" strokeWidth="1.6" />
          {[10, 26, 42, 58, 74, 90, 106, 118].map((y) => (
            <line key={y} x1="-8" y1={y + 6} x2="0" y2={y} stroke="#484e68" strokeWidth="1.2" />
          ))}

          {mode === 'original' ? (
            <path
              d="M0 10h250v38h18v28h-18v38H0z"
              fill="#cbd2ec"
              stroke="#121420"
              strokeWidth="2"
            />
          ) : (
            <>
              <path
                d="M0 10h56l194 38v28L56 114H0V84l44-9 72-13-72-13L0 40z"
                fill="#121420"
                stroke="#121420"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <polygon points="48,27 174,51 48,55" fill="#f5f7fd" />
              <polygon points="48,97 174,73 48,69" fill="#f5f7fd" />
            </>
          )}

          {/* Mounting bolt holes */}
          <circle cx="22" cy="28" r="7.5" fill="#f5f7fd" stroke="#3b82f6" strokeWidth="2" />
          <circle cx="22" cy="96" r="7.5" fill="#f5f7fd" stroke="#3b82f6" strokeWidth="2" />

          {/* Applied downward load vector */}
          <line x1="278" y1="62" x2="278" y2="108" stroke="#b4232a" strokeWidth="2.4" />
          <polygon points="278,116 272,105 284,105" fill="#b4232a" />
          <text x="288" y="92" fill="#b4232a" fontSize="10.5" fontFamily="monospace" fontWeight="600">
            2000 N
          </text>
        </g>
      )}

      {part === 'robot_link' && (
        <g transform="translate(44, 34)">
          {mode === 'original' ? (
            <rect
              x="8"
              y="18"
              width="316"
              height="68"
              rx="34"
              fill="#cbd2ec"
              stroke="#121420"
              strokeWidth="2"
            />
          ) : (
            <>
              <path
                d="M42 18h248a34 34 0 0 1 0 68H42a34 34 0 0 1 0-68z"
                fill="#121420"
                stroke="#121420"
                strokeWidth="2"
              />
              <polygon points="78,34 156,48 78,70" fill="#f5f7fd" />
              <polygon points="168,34 252,34 210,50" fill="#f5f7fd" />
              <polygon points="168,70 252,70 210,54" fill="#f5f7fd" />
            </>
          )}
          <circle cx="42" cy="52" r="11" fill="#f5f7fd" stroke="#3b82f6" strokeWidth="2.2" />
          <circle cx="290" cy="52" r="11" fill="#f5f7fd" stroke="#b4232a" strokeWidth="2.2" />
          <line x1="290" y1="66" x2="290" y2="104" stroke="#b4232a" strokeWidth="2.4" />
          <polygon points="290,112 284,101 296,101" fill="#b4232a" />
          <text x="300" y="96" fill="#b4232a" fontSize="10.5" fontFamily="monospace" fontWeight="600">
            800 N
          </text>
        </g>
      )}

      {part === 'cantilever' && (
        <g transform="translate(46, 44)">
          <line x1="0" y1="0" x2="0" y2="86" stroke="#484e68" strokeWidth="1.6" />
          {[8, 22, 36, 50, 64, 78].map((y) => (
            <line key={y} x1="-8" y1={y + 6} x2="0" y2={y} stroke="#484e68" strokeWidth="1.2" />
          ))}
          {mode === 'original' ? (
            <rect
              x="0"
              y="16"
              width="312"
              height="48"
              fill="#cbd2ec"
              stroke="#121420"
              strokeWidth="2"
            />
          ) : (
            <>
              <rect
                x="0"
                y="16"
                width="312"
                height="48"
                fill="#121420"
                stroke="#121420"
                strokeWidth="2"
              />
              <polygon points="24,24 102,24 62,38" fill="#f5f7fd" />
              <polygon points="24,56 102,56 62,42" fill="#f5f7fd" />
              <polygon points="118,24 196,24 156,38" fill="#f5f7fd" />
              <polygon points="118,56 196,56 156,42" fill="#f5f7fd" />
              <polygon points="212,24 282,36 212,56" fill="#f5f7fd" />
            </>
          )}
          <line x1="312" y1="40" x2="312" y2="84" stroke="#b4232a" strokeWidth="2.4" />
          <polygon points="312,92 306,81 318,81" fill="#b4232a" />
          <text x="268" y="106" fill="#b4232a" fontSize="10.5" fontFamily="monospace" fontWeight="600">
            100 N
          </text>
        </g>
      )}
    </svg>
  )
}

export default function LandingPage() {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [heroMode, setHeroMode] = useState<'optimized' | 'original'>('optimized')
  const [openStage, setOpenStage] = useState<number>(0)
  const [selectedBench, setSelectedBench] = useState<BenchmarkCase['key']>('bracket')

  const rootRef = useRef<HTMLDivElement>(null)
  const lenisRef = useRef<Lenis | null>(null)
  const heroSvgRef = useRef<HTMLDivElement>(null)
  const heroMetricsRef = useRef<HTMLDivElement>(null)
  const stageBodyRef = useRef<HTMLParagraphElement>(null)
  const benchDetailRef = useRef<HTMLDivElement>(null)
  const benchMeterRef = useRef<HTMLSpanElement>(null)
  const reducedMotionRef = useRef(false)
  const didMountToggleRef = useRef(false)
  const didMountStageRef = useRef(false)
  const didMountBenchRef = useRef(false)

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

  // Lenis smooth scrolling + GSAP ScrollTrigger & SplitText choreography
  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    reducedMotionRef.current = reduced
    if (reduced) return

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    })
    lenisRef.current = lenis

    const onLenisScroll = () => ScrollTrigger.update()
    lenis.on('scroll', onLenisScroll)

    const tick = (time: number) => {
      lenis.raf(time * 1000)
    }
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    const ctx = gsap.context(() => {
      // 1. Top viewport scroll-progress hairline
      gsap.to('.nmo-scroll-rail > i', {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: root,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
        },
      })

      // 2. Header quiet entrance
      gsap.from('.nmo-header', {
        y: -14,
        opacity: 0,
        duration: 0.7,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      })

      // 3. Hero SplitText line-mask curtain reveal
      SplitText.create('.nmo-hero-headline', {
        type: 'lines',
        linesClass: 'nmo-split-line',
        mask: 'lines',
        autoSplit: true,
        onSplit(self) {
          return gsap.from(self.lines, {
            yPercent: 112,
            opacity: 0,
            duration: 0.95,
            stagger: 0.085,
            ease: 'power4.out',
            clearProps: 'transform,opacity',
          })
        },
      })

      // 4. Hero right copy + specs
      gsap.from('.nmo-hero-side > *, .nmo-hero-specs', {
        y: 22,
        opacity: 0,
        duration: 0.8,
        stagger: 0.09,
        delay: 0.25,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      })

      // 5. Hero white curtain showcase entrance + subtle scroll lift
      gsap.from('.nmo-hero-curtain', {
        y: 44,
        opacity: 0,
        scale: 0.97,
        duration: 0.9,
        delay: 0.34,
        ease: 'power4.out',
        clearProps: 'opacity',
      })

      gsap.to('.nmo-hero-curtain', {
        yPercent: -4,
        ease: 'none',
        scrollTrigger: {
          trigger: '.nmo-hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      })

      // 6. Section headings masked SplitText scroll reveals
      gsap.utils.toArray<HTMLElement>('.nmo-sec-title, .nmo-closing-title').forEach((heading) => {
        SplitText.create(heading, {
          type: 'lines',
          linesClass: 'nmo-split-line',
          mask: 'lines',
          autoSplit: true,
          onSplit(self) {
            return gsap.from(self.lines, {
              yPercent: 110,
              opacity: 0,
              duration: 0.85,
              stagger: 0.075,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
              scrollTrigger: {
                trigger: heading,
                start: 'top 86%',
                once: true,
              },
            })
          },
        })
      })

      // 7. Section 2: Ledger strip columns + numeric count-ups
      gsap.from('.nmo-ledger-cell', {
        y: 26,
        opacity: 0,
        duration: 0.7,
        stagger: 0.09,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.nmo-ledger',
          start: 'top 85%',
          once: true,
        },
      })

      gsap.utils.toArray<HTMLElement>('.nmo-ledger-num[data-count]').forEach((el) => {
        const target = Number(el.dataset.count || '0')
        const decimals = Number(el.dataset.decimals || '0')
        const prefix = el.dataset.prefix || ''
        const suffix = el.dataset.suffix || ''
        const pad = Number(el.dataset.pad || '0')
        const proxy = { val: 0 }

        gsap.to(proxy, {
          val: target,
          duration: 1.2,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '.nmo-ledger',
            start: 'top 85%',
            once: true,
          },
          onUpdate() {
            const raw = decimals > 0 ? proxy.val.toFixed(decimals) : Math.round(proxy.val).toString()
            const text = pad > 0 ? raw.padStart(pad, '0') : raw
            el.textContent = `${prefix}${text}${suffix}`
          },
        })
      })

      // 8. Section 3: Pipeline curtain panels stagger
      gsap.from('.nmo-stage-curtain', {
        x: 28,
        opacity: 0,
        duration: 0.65,
        stagger: 0.075,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.nmo-stage-stack',
          start: 'top 84%',
          once: true,
        },
      })

      // 9. Section 4: Floating white benchmark canvas lift
      gsap.from('.nmo-bench-canvas', {
        y: 38,
        opacity: 0,
        duration: 0.85,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.nmo-bench-wrap',
          start: 'top 84%',
          once: true,
        },
      })

      // 10. Section 5: Verification bridge horizontal cascade + center float
      gsap.from('.nmo-bridge-flow > *', {
        y: 24,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'opacity',
        scrollTrigger: {
          trigger: '.nmo-bridge-flow',
          start: 'top 84%',
          once: true,
        },
      })

      gsap.fromTo(
        '.nmo-bridge-node.center',
        { yPercent: 4 },
        {
          yPercent: -4,
          ease: 'none',
          scrollTrigger: {
            trigger: '.nmo-bridge-band',
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        }
      )

      // 11. Section 6: Staggered dual-slab entrance + gentle parallax drift
      gsap.from('.nmo-slab-white', {
        y: 30,
        opacity: 0,
        duration: 0.78,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.nmo-scope',
          start: 'top 84%',
          once: true,
        },
      })

      gsap.from('.nmo-slab-dark', {
        y: 38,
        opacity: 0,
        duration: 0.82,
        delay: 0.1,
        ease: 'power3.out',
        clearProps: 'opacity',
        scrollTrigger: {
          trigger: '.nmo-scope',
          start: 'top 84%',
          once: true,
        },
      })

      gsap.fromTo(
        '.nmo-slab-dark',
        { yPercent: 3 },
        {
          yPercent: -4,
          ease: 'none',
          scrollTrigger: {
            trigger: '.nmo-scope',
            start: 'top bottom',
            end: 'bottom top',
            scrub: true,
          },
        }
      )

      // 12. Section 7: Closing CTA actions
      gsap.from('.nmo-closing-actions', {
        y: 18,
        opacity: 0,
        duration: 0.68,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '.nmo-closing',
          start: 'top 85%',
          once: true,
        },
      })
    }, root)

    const refresh = () => ScrollTrigger.refresh()
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(refresh).catch(() => {})
    }

    return () => {
      ctx.revert()
      gsap.ticker.remove(tick)
      lenis.off('scroll', onLenisScroll)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  // Micro-animation when toggling hero Original / Optimized bracket
  useEffect(() => {
    if (!didMountToggleRef.current) {
      didMountToggleRef.current = true
      return
    }
    if (reducedMotionRef.current) return
    if (heroSvgRef.current) {
      gsap.fromTo(
        heroSvgRef.current,
        { opacity: 0.3, scale: 0.97 },
        { opacity: 1, scale: 1, duration: 0.35, ease: 'power3.out', clearProps: 'transform,opacity' }
      )
    }
    if (heroMetricsRef.current) {
      gsap.fromTo(
        heroMetricsRef.current.querySelectorAll('strong'),
        { y: 8, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.32, stagger: 0.05, ease: 'power3.out', clearProps: 'transform,opacity' }
      )
    }
  }, [heroMode])

  // Micro-animation when expanding a pipeline stage
  useEffect(() => {
    if (!didMountStageRef.current) {
      didMountStageRef.current = true
      return
    }
    if (reducedMotionRef.current || !stageBodyRef.current) return
    gsap.fromTo(
      stageBodyRef.current,
      { y: 8, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.3, ease: 'power2.out', clearProps: 'transform,opacity' }
    )
  }, [openStage])

  // Micro-animation when switching benchmark tabs
  useEffect(() => {
    if (!didMountBenchRef.current) {
      didMountBenchRef.current = true
      return
    }
    if (reducedMotionRef.current) return
    if (benchDetailRef.current) {
      gsap.fromTo(
        benchDetailRef.current,
        { y: 10, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.36, ease: 'power3.out', clearProps: 'transform,opacity' }
      )
    }
    if (benchMeterRef.current) {
      const targetScale =
        (BENCHMARKS.find((b) => b.key === selectedBench)?.retainPct ?? 50) / 100
      gsap.fromTo(
        benchMeterRef.current,
        { scaleX: 0 },
        { scaleX: targetScale, duration: 0.55, ease: 'power3.out' }
      )
    }
  }, [selectedBench])

  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>, selector: string) => {
    if (reducedMotionRef.current || !lenisRef.current) return
    const target = document.querySelector<HTMLElement>(selector)
    if (!target) return
    e.preventDefault()
    lenisRef.current.scrollTo(target, { offset: -16 })
  }

  const activeBench = BENCHMARKS.find((b) => b.key === selectedBench) || BENCHMARKS[0]

  return (
    <div ref={rootRef} className="nmo-land">
      <div className="nmo-scroll-rail" aria-hidden="true">
        <i />
      </div>

      {/* Minimal Header */}
      <header className="nmo-header">
        <Link href="/" className="nmo-brand">
          <MachinaMark />
          <span className="nmo-wordmark">machina</span>
        </Link>

        <nav className="nmo-nav" aria-label="Primary navigation">
          <a
            href="#pipeline"
            className="nmo-nav-link is-active nmo-curtain-trigger"
            onClick={(e) => scrollToSection(e, '#pipeline')}
          >
            <CurtainText text="Pipeline" />
          </a>
          <a
            href="#benchmarks"
            className="nmo-nav-link nmo-curtain-trigger"
            onClick={(e) => scrollToSection(e, '#benchmarks')}
          >
            <CurtainText text="Benchmarks" />
          </a>
          <a
            href="#verification"
            className="nmo-nav-link nmo-curtain-trigger"
            onClick={(e) => scrollToSection(e, '#verification')}
          >
            <CurtainText text="Verification" />
          </a>
          <a
            href="#scope"
            className="nmo-nav-link nmo-curtain-trigger"
            onClick={(e) => scrollToSection(e, '#scope')}
          >
            <CurtainText text="Scope" />
          </a>
          {user ? (
            <>
              <Link href="/dashboard/" className="nmo-nav-link nmo-curtain-trigger">
                <CurtainText text="Dashboard" />
              </Link>
              <Link href="/workspace/" className="nmo-nav-cta nmo-curtain-trigger">
                <CurtainText text="Workspace" />
              </Link>
            </>
          ) : (
            <>
              <Link href="/login/" className="nmo-nav-link nmo-curtain-trigger">
                <CurtainText text="Sign in" />
              </Link>
              <Link href="/register/" className="nmo-nav-cta nmo-curtain-trigger">
                <CurtainText text="Get started" />
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="nmo-main">
        {/* SECTION 1: HERO — Balanced 2-Column Editorial Composition */}
        <section className="nmo-hero" aria-label="Introduction">
          <div className="nmo-hero-left">
            <h1 className="nmo-hero-headline">
              <span className="line">Parts</span>
              <span className="line">shaped by</span>
              <span className="line">stress not</span>
              <span className="line">excess</span>
              <span className="line">material</span>
            </h1>

            <div className="nmo-hero-specs">
              <span>Units: mm · N · MPa</span>
              <span>Solver: Q4 SIMP + CalculiX C3D10</span>
              <span>Scope: 2.5D Prismatic</span>
            </div>
          </div>

          <div className="nmo-hero-right">
            <div className="nmo-hero-side">
              <p className="nmo-hero-note">
                Upload a flat 2.5D STEP solid, carve away unstressed mass with robust SIMP, and
                verify every rebuilt part independently in 3D CalculiX.
              </p>
              <div className="nmo-hero-actions">
                <Link
                  href={user ? '/workspace/' : '/register/'}
                  className="nmo-pill-btn nmo-curtain-trigger"
                >
                  <CurtainText text={user ? 'Open workspace' : 'Create account'} />
                </Link>
                <a
                  href="#benchmarks"
                  className="nmo-text-link"
                  onClick={(e) => scrollToSection(e, '#benchmarks')}
                >
                  Saved benchmark proof
                </a>
              </div>
            </div>

            <aside className="nmo-hero-curtain" aria-label="Wall bracket curtain comparison">
              <div className="nmo-curtain-top">
                <span className="nmo-curtain-tag">WALL BRACKET · 2000 N · C3D10</span>
                <div className="nmo-seg-toggle" role="group" aria-label="Bracket geometry toggle">
                  <button
                    type="button"
                    className={heroMode === 'original' ? 'is-on' : ''}
                    onClick={() => setHeroMode('original')}
                  >
                    Original
                  </button>
                  <button
                    type="button"
                    className={heroMode === 'optimized' ? 'is-on' : ''}
                    onClick={() => setHeroMode('optimized')}
                  >
                    Optimized
                  </button>
                </div>
              </div>

              <div ref={heroSvgRef} className="nmo-curtain-svg">
                <PartBlueprintSvg part="bracket" mode={heroMode} />
              </div>

              <div ref={heroMetricsRef} className="nmo-curtain-metrics">
                <div>
                  <span>Mass</span>
                  <strong>{heroMode === 'original' ? '242.6 g' : '97.6 g (-59.8%)'}</strong>
                </div>
                <div>
                  <span>Max disp.</span>
                  <strong>{heroMode === 'original' ? '0.0940 mm' : '0.1873 mm'}</strong>
                </div>
                <div>
                  <span>Safety factor</span>
                  <strong>{heroMode === 'original' ? '4.27' : '4.81'}</strong>
                </div>
              </div>
            </aside>
          </div>
        </section>

        {/* SECTION 2: HORIZONTAL LEDGER STRIP — Unequal 4-column typographic table */}
        <section className="nmo-ledger" aria-label="Core engineering figures">
          <div className="nmo-ledger-cell">
            <span
              className="nmo-ledger-num"
              data-count="59.8"
              data-decimals="1"
              data-prefix="-"
              data-suffix="%"
            >
              -59.8%
            </span>
            <p className="nmo-ledger-cap">
              Mass removed on the saved Wall bracket benchmark while holding SF 4.81.
            </p>
          </div>
          <div className="nmo-ledger-cell">
            <span
              className="nmo-ledger-num"
              data-count="0.07"
              data-decimals="2"
              data-suffix="%"
            >
              0.07%
            </span>
            <p className="nmo-ledger-cap">
              2D Q4 vs 3D CalculiX solid displacement gap on the Wall bracket baseline.
            </p>
          </div>
          <div className="nmo-ledger-cell">
            <span className="nmo-ledger-num">2.5D</span>
            <p className="nmo-ledger-cap">
              Constant-thickness prismatic scope in mm, N, and MPa for laser, waterjet, or mill.
            </p>
          </div>
          <div className="nmo-ledger-cell">
            <span className="nmo-ledger-num" data-count="2" data-pad="2">
              02
            </span>
            <p className="nmo-ledger-cap">
              Independent solvers: our Q4 optimizer never validates its own geometry.
            </p>
          </div>
        </section>

        {/* SECTION 3: STICKY LEFT HEADLINE + SCROLLING RIGHT CURTAIN STACK */}
        <section id="pipeline" className="nmo-pipeline">
          <div className="nmo-pipeline-sticky">
            <h2 className="nmo-sec-title">
              Six stages
              <br />
              from step
              <br />
              to proof
            </h2>
            <p className="nmo-sec-sub">
              Every job runs deterministically in a local Python worker with live density previews
              and full CAD reconstruction before verification.
            </p>
            <div className="nmo-stage-index">
              <span>STAGE {STAGES[openStage].num} / 06</span>
              <span className="bar" aria-hidden="true">
                <i style={{ transform: `scaleX(${(openStage + 1) / STAGES.length})` }} />
              </span>
            </div>
          </div>

          <div className="nmo-stage-stack">
            {STAGES.map((stage, idx) => {
              const isOpen = idx === openStage
              return (
                <button
                  key={stage.num}
                  type="button"
                  className={`nmo-stage-curtain ${isOpen ? 'is-open' : ''}`}
                  onClick={() => setOpenStage(idx)}
                  aria-expanded={isOpen}
                >
                  <div className="nmo-stage-head">
                    <span className="nmo-stage-num">{stage.num}</span>
                    <span className="nmo-stage-title">{stage.title}</span>
                    <span className="nmo-stage-io">{stage.io}</span>
                  </div>
                  {isOpen && (
                    <p ref={stageBodyRef} className="nmo-stage-body">
                      {stage.desc}
                    </p>
                  )}
                </button>
              )
            })}
          </div>
        </section>

        {/* SECTION 4: MASTER-DETAIL STAGE — Floating White Curtain Canvas */}
        <section id="benchmarks" className="nmo-bench-wrap">
          <div className="nmo-bench-canvas">
            <div className="nmo-bench-top">
              <h2 className="nmo-sec-title">Saved benchmark evidence</h2>
              <p className="nmo-sec-sub">
                Measured by <code>benchmarks/run.py</code> on 3D quadratic tetrahedra (CalculiX
                C3D10). Failed checks are shown openly, never tuned away.
              </p>
            </div>

            <div className="nmo-bench-stage">
              <div className="nmo-bench-rail" role="tablist" aria-label="Saved benchmark parts">
                {BENCHMARKS.map((b) => {
                  const selected = b.key === selectedBench
                  return (
                    <button
                      key={b.key}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`nmo-rail-item ${selected ? 'is-selected' : ''}`}
                      onClick={() => setSelectedBench(b.key)}
                    >
                      <div>
                        <span className="nmo-rail-name">
                          {b.index} · {b.name}
                        </span>
                        <span className="nmo-rail-dims">
                          {b.dims} · {b.load}
                        </span>
                      </div>
                      <span className="nmo-rail-delta">{b.saving}</span>
                    </button>
                  )
                })}
              </div>

              <div ref={benchDetailRef} className="nmo-bench-detail" role="tabpanel">
                <div className="nmo-detail-head">
                  <h3>{activeBench.name}</h3>
                  <span className={`nmo-status-pill ${activeBench.status}`}>
                    {activeBench.verdict}
                  </span>
                </div>

                <div className="nmo-bench-visual-row">
                  <div className="nmo-bench-svg-box">
                    <span className="nmo-bench-svg-cap">Original Solid</span>
                    <PartBlueprintSvg part={activeBench.key} mode="original" />
                  </div>
                  <div className="nmo-bench-svg-box">
                    <span className="nmo-bench-svg-cap">Optimized Rebuild ({activeBench.saving})</span>
                    <PartBlueprintSvg part={activeBench.key} mode="optimized" />
                  </div>
                </div>

                <div className="nmo-mass-meter">
                  <div className="nmo-meter-row">
                    <span>Retained mass vs original solid</span>
                    <span>
                      {activeBench.retainPct.toFixed(1)}% retained ({activeBench.saving})
                    </span>
                  </div>
                  <div className="nmo-meter-track">
                    <span
                      ref={benchMeterRef}
                      className={`nmo-meter-fill ${activeBench.status === 'fail' ? 'fail' : ''}`}
                      style={{ transform: `scaleX(${activeBench.retainPct / 100})` }}
                    />
                  </div>
                </div>

                <div className="nmo-table-wrap">
                  <table className="nmo-table">
                    <thead>
                      <tr>
                        <th>Configuration</th>
                        <th>Mass</th>
                        <th>Compliance</th>
                        <th>Max disp.</th>
                        <th>Max vM</th>
                        <th>SF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeBench.rows.map((r) => (
                        <tr key={r.part} className={r.isOpt ? 'is-opt' : ''}>
                          <td>{r.part}</td>
                          <td>{r.mass}</td>
                          <td>{r.compliance}</td>
                          <td>{r.disp}</td>
                          <td>{r.stress}</td>
                          <td>{r.sf}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <p className={`nmo-detail-note ${activeBench.status === 'fail' ? 'fail' : ''}`}>
                  {activeBench.summary}
                </p>
                <span className="nmo-curtain-tag">{activeBench.gapNote}</span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: ARCHITECTURAL SOLVER BRIDGE — Grid Canvas Diagram */}
        <section id="verification" className="nmo-bridge-band">
          <div className="nmo-bridge-head">
            <h2 className="nmo-sec-title">
              Independent
              <br />
              verification bridge
            </h2>
            <p className="nmo-sec-sub">
              The optimizer never grades its own mesh. Rebuilt STEP solids cross into an isolated
              Netgen + CalculiX container via stdin.
            </p>
          </div>

          <div className="nmo-bridge-flow">
            <article className="nmo-bridge-node">
              <div>
                <h4>01 · Q4 Optimizer</h4>
                <p>
                  Custom plane-stress bilinear quad solver on a regular grid with robust eroded /
                  dilated SIMP and OC updates.
                </p>
              </div>
              <div className="nmo-bridge-spec">ENGINE: NUMPY + SCIPY SPARSE</div>
            </article>

            <div className="nmo-bridge-arrow" aria-hidden="true">
              -&gt;
            </div>

            <article className="nmo-bridge-node center">
              <h4>02 · CAD Intersection</h4>
              <p>
                Contours at 0.5 are smoothed, extruded to thickness, and intersected with your
                original solid so bolt holes never drift.
              </p>
              <div
                className="nmo-bridge-spec"
                style={{ borderTopColor: 'rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.75)' }}
              >
                EXACT BOUNDARY PRESERVATION
              </div>
            </article>

            <div className="nmo-bridge-arrow" aria-hidden="true">
              -&gt;
            </div>

            <article className="nmo-bridge-node">
              <div>
                <h4>03 · CalculiX C3D10</h4>
                <p>
                  Netgen quadratic tetrahedra solved in an isolated CalculiX container across
                  original, refined (0.65x), and thin-plate baselines.
                </p>
              </div>
              <div className="nmo-bridge-spec">DOCKER / NATIVE CCX · SEPARATE MESH</div>
            </article>
          </div>
        </section>

        {/* SECTION 6: STAGGERED OFFSET DUAL-SLAB — Honest Scope & Limits */}
        <section id="scope" className="nmo-scope">
          <div className="nmo-slab-white">
            <h3>What works today</h3>
            <ul className="nmo-check-list">
              <li>
                <span className="nmo-tag-mono">01</span>
                <span>Single constant-thickness prismatic STEP solids up to 20 MB.</span>
              </li>
              <li>
                <span className="nmo-tag-mono">02</span>
                <span>In-plane static forces with bolt-hole supports and keep-solid / keep-void regions.</span>
              </li>
              <li>
                <span className="nmo-tag-mono">03</span>
                <span>Raster manufacturing checks: single connected piece, min wall, slot width, inside corner radius.</span>
              </li>
              <li>
                <span className="nmo-tag-mono">04</span>
                <span>Live density canvas, 3D deformed mesh compare, plus STEP, STL, and PDF exports.</span>
              </li>
            </ul>
          </div>

          <div className="nmo-slab-dark">
            <h3>Not checked &amp; caveats</h3>
            <ul className="nmo-check-list">
              <li>
                <span className="nmo-tag-mono">NA</span>
                <span>Not checked: buckling, fatigue, modal vibration, bolted-joint contact, out-of-plane loads.</span>
              </li>
              <li>
                <span className="nmo-tag-mono">MAT</span>
                <span>Material properties are unconfirmed handbook figures — check against supplier data.</span>
              </li>
              <li>
                <span className="nmo-tag-mono">AI</span>
                <span>AI warm-start code exists in the repo, but no trained model is installed.</span>
              </li>
              <li>
                <span className="nmo-tag-mono">REG</span>
                <span>Local engineering prototype; not a safety certification or commercial-solver replacement.</span>
              </li>
            </ul>
          </div>
        </section>

        {/* SECTION 7: MONUMENTAL CLOSING CTA + HAIRLINE FOOTER */}
        <section className="nmo-closing">
          <div className="nmo-closing-row">
            <h2 className="nmo-closing-title">Start with one step file</h2>
            <div className="nmo-closing-actions">
              <Link
                href={user ? '/workspace/' : '/register/'}
                className="nmo-pill-btn nmo-curtain-trigger"
              >
                <CurtainText text={user ? 'Open workspace' : 'Create account'} />
              </Link>
              <Link
                href={user ? '/dashboard/' : '/login/'}
                className="nmo-pill-white nmo-curtain-trigger"
              >
                <CurtainText text={user ? 'Go to dashboard' : 'Sign in'} />
              </Link>
            </div>
          </div>

          <footer className="nmo-footer">
            <span>machina · team dot coder · local 2.5d topology optimization</span>
            <span>units: mm · N · MPa · not validated for production use</span>
          </footer>
        </section>
      </main>
    </div>
  )
}

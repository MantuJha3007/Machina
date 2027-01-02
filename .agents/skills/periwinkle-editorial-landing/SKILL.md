---
name: periwinkle-editorial-landing
description: Design and build editorial, high-contrast periwinkle-and-white landing pages with monumental light-weight geometric uppercase display typography, label-curtain transitions, overlapping white rounded-corner cards, and strictly distinct layouts per section. Use when editing, extending, or auditing the Machina landing page (`web/src/app/page.tsx`, `web/src/app/landing.css`) or creating new editorial marketing pages in this aesthetic.
---

# Periwinkle Editorial Landing

## Aesthetic & Visual Tokens

- **Ground canvas**: Cool periwinkle-lavender (`#cbd2ec`) with secondary tonal band (`#dce1f4`) for architectural diagrams.
- **Curtain surface**: Crisp white (`#ffffff`) with generous rounded corners (`24px`–`36px`) that overlap monumental typography and section edges (`label-curtain` depth).
- **Primary ink**: Deep midnight charcoal (`#121420`) — never pure `#000000` — paired with cool slate muted ink (`#484e68`) and hairline rules (`rgba(18, 20, 32, 0.14)`).
- **Contrast slab**: Deep midnight (`#121420`) used sparingly (at most one offset contrast block) with `#cbd2ec` / `#ffffff` text.
- **Signal colors**: Reserved strictly for engineering verification status (`pass` `#1b6b42` / `#e4f3eb`, `fail` `#b4232a` / `#fbe9ea`, `not-checked` `#484e68` / `#e6e9f5`). Never use decorative neon gradients.

## Typography Rules

1. **Display (`Jura`, weights 300/400/500)**: Monumental ALL-CAPS geometric headlines (`clamp(2.75rem, 7.6vw, 7rem)`), tight leading (`0.94`–`1.02`), slight negative tracking (`-0.025em`), light-to-regular stroke weight so large type feels architectural rather than heavy.
2. **Body & UI (`Plus Jakarta Sans`)**: Clean editorial prose (`13.5px`–`15.5px`), constrained line lengths (`max-width: 245px` for hero side-notes, `<= 62ch` elsewhere), sentence case.
3. **Engineering Telemetry (`JetBrains Mono`)**: Tabular numerals (`font-variant-numeric: tabular-nums`) for all masses, displacements, safety factors, and units (`mm · N · MPa`).

## Header & Navigation

- Single minimal top bar: custom lowercase geometric wordmark (`machina`) on the left; uppercase tracked micro-links (`11px`, `letter-spacing: 0.08em`) on the right with a `1px` bottom underline on active/hover states (`label-curtain` slide).
- Keep primary auth links (`Sign in`, `Get started` / `Dashboard`, `Open Workspace`) clean and inline — never stack heavy SaaS button bars in the header.

## Layout Diversity Mandate

**Never repeat a section layout on the same page.** Avoid generic 3-column equal-height card grids. Every section must use a structurally distinct composition:

1. **Hero**: Asymmetric 70/30 split — left monumental stacked uppercase display type, far-right compact editorial caption, and an overlapping white rounded-corner curtain wedge rising from the bottom baseline.
2. **Core Ledger**: Full-width hairline-ruled horizontal strip divided into unequal typographic columns (`1.4fr 1fr 1fr 1.2fr`) with oversized tabular numbers.
3. **Pipeline**: Sticky left editorial headline anchor paired with a scrolling right stack of interactive white curtain panels.
4. **Benchmarks (Master-Detail Stage)**: Full-width rounded white curtain canvas containing a vertical left selector rail and a single large-scale right comparison stage (SVG silhouette + proportional mass bar + CalculiX verification table).
5. **Solver Architecture**: Centered horizontal 3-node bridge diagram on a faint architectural grid band (`#dce1f4`).
6. **Scope & Limits**: Staggered offset asymmetric dual-slab (62% white left slab + 38% deep-ink right slab offset downward).
7. **Closing CTA & Footer**: Full-bleed typographic statement with pill actions and a single-line hairline footer.

## Motion, Lenis & GSAP Architecture

- **Smooth scroll**: Use `lenis` synced to `gsap.ticker` (`ScrollTrigger.update`, `gsap.ticker.lagSmoothing(0)`) inside a single `useEffect` with full teardown on unmount. Keep document-level height unlocked only when `.nmo-land` is present (`html:has(.nmo-land)`), never altering `/workspace/` viewport sizing.
- **Text reveals**: Use `gsap/SplitText` (`SplitText.create(..., { type: 'lines', mask: 'lines', autoSplit: true })`) for masked upward line-curtain reveals on the hero display headline and section titles.
- **GPU-only properties**: Animate `transform` (`x`, `y`, `scale`, `scaleX`) and `opacity` exclusively — use `scaleX` (`transform-origin: left center`) for progress bars and mass-retention meters rather than `width`.
- **Label-curtain & micro-interactions**: Hover label-curtain vertical text swaps in CSS; tactile micro-transitions on interactive toggles (hero bracket toggle, pipeline curtain accordion, benchmark selector rail).
- **Reduced motion**: Always short-circuit Lenis and GSAP entrance/scroll animations when `prefers-reduced-motion: reduce` matches.

## Machina Engineering Integrity

- Do **not** invent, round away, or hide benchmark numbers or failed checks. Keep exact saved CalculiX C3D10 metrics from `benchmarks/RESULTS.md` (including the Cantilever beam minimum-wall failure) and explicitly list unchecked physics (`buckling`, `fatigue`, `vibration`, `bolted-joint contact`, `out-of-plane loads`).
- Keep landing styles scoped (`web/src/app/landing.css` / `.nmo-land`) so `/workspace/`, `/dashboard/`, `/login/`, and `/register/` styles in `globals.css` and `tests/test_ui.py` remain unaffected.
- Always preserve `<div id="root">` in `web/src/app/layout.tsx` (checked by `web/test/integration.mjs`).

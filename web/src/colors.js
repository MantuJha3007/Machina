// Turbo-like ramp for results; grey ramp for density.
const STOPS = [
  [0.0, [48, 18, 130]], [0.15, [40, 100, 220]], [0.35, [30, 190, 190]],
  [0.55, [120, 210, 80]], [0.75, [245, 190, 40]], [0.9, [235, 90, 30]], [1.0, [150, 20, 20]],
]

export function ramp(t) {
  const x = Math.min(1, Math.max(0, t))
  for (let i = 1; i < STOPS.length; i++) {
    const [b, cb] = STOPS[i]
    const [a, ca] = STOPS[i - 1]
    if (x <= b) {
      const f = (x - a) / (b - a)
      return ca.map((c, k) => (c + f * (cb[k] - c)) / 255)
    }
  }
  return STOPS[STOPS.length - 1][1].map((c) => c / 255)
}

// Density: removal candidates red, intermediate amber, retained slate.
export function densityColor(rho) {
  if (rho < 0.1) return [0.93, 0.82, 0.8]
  if (rho < 0.9) return [0.92, 0.64, 0.14]
  return [0.28, 0.33, 0.41]
}

export const rampCss = `linear-gradient(90deg, ${STOPS.map(
  ([s, c]) => `rgb(${c.join(',')}) ${s * 100}%`).join(', ')})`

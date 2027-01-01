// Turbo-like ramp for results; slate/amber/pink ramp for density.
const STOPS: Array<[number, [number, number, number]]> = [
  [0.0, [48, 18, 130]],
  [0.15, [40, 100, 220]],
  [0.35, [30, 190, 190]],
  [0.55, [120, 210, 80]],
  [0.75, [245, 190, 40]],
  [0.9, [235, 90, 30]],
  [1.0, [150, 20, 20]],
]

export function ramp(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t))
  for (let i = 1; i < STOPS.length; i++) {
    const [b, cb] = STOPS[i]
    const [a, ca] = STOPS[i - 1]
    if (x <= b) {
      const f = (x - a) / (b - a)
      return [
        (ca[0] + f * (cb[0] - ca[0])) / 255,
        (ca[1] + f * (cb[1] - ca[1])) / 255,
        (ca[2] + f * (cb[2] - ca[2])) / 255,
      ]
    }
  }
  const last = STOPS[STOPS.length - 1][1]
  return [last[0] / 255, last[1] / 255, last[2] / 255]
}

// Density: removal candidates pink, intermediate amber, retained slate.
export function densityColor(rho: number): [number, number, number] {
  if (rho < 0.1) return [0.93, 0.82, 0.8]
  if (rho < 0.9) return [0.92, 0.64, 0.14]
  return [0.28, 0.33, 0.41]
}

export const rampCss = `linear-gradient(90deg, ${STOPS.map(
  ([s, c]) => `rgb(${c.join(',')}) ${s * 100}%`,
).join(', ')})`

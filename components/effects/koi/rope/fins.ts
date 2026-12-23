import { chance, mix, rise } from '@/components/effects/koi/numbers'
import { type InkMesh, KIND, PAINTS } from './ink-mesh'
import { LINKS, newHold, type Rope } from './rope'
import type { Vec3 } from './vectors'

/** Big and small blades in turn, so the ridge looks torn and not like a saw. */
const SIZES = [1, 0.62, 0.86, 0.5, 0.95, 0.7, 0.55] as const
const STEPS = 7
/** Blades stand at least this far apart, in pixels of the drawing. */
const LEAST_GAP = 15
/** Rows of scales between two blades. */
const EVERY = 1.9

const hold = newHold()
const points: Vec3[] = Array.from({ length: STEPS + 1 }, () => [0, 0, 0])

/**
 * The jagged fin along the spine. Every blade is rooted in the back at its own
 * row of scales, so it stays with the skin when the body grows or turns.
 * `grown` runs from the head to the tail.
 */
export function drawFins(
  mesh: InkMesh,
  rope: Rope,
  { grown, sway }: { grown: number; sway: number }
) {
  if (grown <= 0) return
  const { rows } = rope
  const total = rows[LINKS - 1] ?? 0
  let link = 1
  let last = Number.NEGATIVE_INFINITY
  for (let blade = 3; blade * EVERY < total - 2; blade++) {
    const row = blade * EVERY
    while (link < LINKS - 1 && (rows[link] ?? 0) < row) link++
    const before = rows[link - 1] ?? 0
    const share =
      (link - 1 + (row - before) / Math.max(1e-3, (rows[link] ?? 0) - before)) /
      (LINKS - 1)
    const here = Math.min(1, Math.max(0, grown * 1.25 - share * 1.0) / 0.25)
    if (here <= 0.01) continue
    rope.hold(share, hold)
    const { at, up, back, half, light } = hold
    const far = share * rope.length
    if (far - last < LEAST_GAP) continue
    last = far
    if (half < 2.4 || (rope.lost[link] ?? 0) > 0.5) continue
    const odd = chance(blade * 3.7)
    const size = (SIZES[blade % SIZES.length] ?? 1) * mix(0.85, 1.18, odd)
    /** Where the back turns away, the fin still stands on the edge we see. */
    const edge = up[2] < 0 ? Math.min(3, 1 / Math.hypot(up[0], up[1])) : 1
    const turned = mix(1, 0.55, rise(1.3, 2.8, edge))
    const tall = half * 0.58 * size * here * turned
    const long = half * mix(0.58, 0.76, odd) * size * here * turned
    const facing = Math.max(0, up[2])
    const lean = 1 + 0.75 * facing
    const wave = Math.sin(blade * 0.55 - sway) * 0.06
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS
      const out =
        half * 0.86 * edge + tall * edge * (1.18 * t - 0.18 * t * t + wave * t)
      const along = long * lean * (0.3 * t + 0.9 * t * t) - half * 0.22
      const point = points[i]
      if (!point) continue
      point[0] = at[0] + up[0] * out + back[0] * along
      point[1] = at[1] + up[1] * out + back[1] * along
      point[2] = at[2] + up[2] * out + 3 + (1 - share) * 40
    }
    const root = half * 0.26 * (0.45 + 0.55 * size) * here
    mesh.ribbon(points, {
      kind: KIND.fin,
      paint: PAINTS.milk,
      light: Math.min(1, light * 1.28 + (light < 1 ? 0.05 : 0)),
      seed: odd * 9,
      half: (t) =>
        (1 + 0.3 * facing) * root * (1 - t) ** 1.05 * (1 + 0.5 * t) + 0.25,
    })
  }
}

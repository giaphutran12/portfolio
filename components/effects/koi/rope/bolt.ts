import { chance, mix } from '@/components/effects/koi/numbers'
import { type InkMesh, KIND, PAINTS } from './ink-mesh'
import type { Vec3 } from './vectors'

const STEPS = 15
/** The bolt changes its shape this often. Slow, so it never strobes. */
const CHANGES = 2.4

const jagged = (from: Vec3, to: Vec3, seed: number, wild: number): Vec3[] =>
  Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS
    const loose = Math.sin(t * Math.PI) ** 0.6
    const side = (chance(seed + i * 1.37) - 0.5) * wild * loose
    const along = (chance(seed + i * 2.11) - 0.5) * wild * 0.35 * loose
    return [
      mix(from[0], to[0], t) + side,
      mix(from[1], to[1], t) + along,
      to[2],
    ]
  })

/** Lightning that strikes a place, with a few side branches. */
export function drawBolt(
  mesh: InkMesh,
  to: Vec3,
  {
    strong,
    clock,
    tall,
    thick,
  }: { strong: number; clock: number; tall: number; thick: number }
) {
  if (strong <= 0.01) return
  const seed = Math.floor(clock * CHANGES) * 17.3
  const from: Vec3 = [to[0] + Math.min(tall, 1700) * 0.34, to[1] - tall, to[2]]
  const wild = Math.min(tall, 1700) * 0.2
  const main = jagged(from, to, seed, wild)
  const strike = (points: readonly Vec3[], size: number) => {
    for (const [wide, light, kind] of [
      [58, strong * 0.55, KIND.glow],
      [15, strong * 0.8, KIND.glow],
      [3.6, 1, KIND.line],
    ] as const) {
      mesh.ribbon(points, {
        kind,
        paint: PAINTS.white,
        light,
        seed: 0,
        half: (t) =>
          thick * wide * size * mix(1, 0.55, t) * (0.4 + 0.6 * strong),
      })
    }
  }
  for (const [at, side, long] of [
    [4, -1, 0.26],
    [7, 1, 0.3],
    [10, -1, 0.2],
  ] as const) {
    const root = main[at]
    if (!root) continue
    const end: Vec3 = [
      root[0] + side * tall * long,
      root[1] + tall * long * 0.75,
      root[2],
    ]
    strike(jagged(root, end, seed + at, wild * 0.45), 0.5)
  }
  strike(main, 1)
}

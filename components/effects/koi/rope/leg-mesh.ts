import { clamp, mix } from '@/components/effects/koi/numbers'
import type { LegShape } from './leg'
import { across, add, blend, cross, take, unit, type Vec3 } from './vectors'

/** Numbers for each corner: place, way out, and what to paint there. */
export const LEG_STRIDE = 12
const MOST = 12_000
const circle = (sides: number) => ({
  sides,
  cos: Array.from({ length: sides + 1 }, (_, i) =>
    Math.cos((i / sides) * Math.PI * 2)
  ),
  sin: Array.from({ length: sides + 1 }, (_, i) =>
    Math.sin((i / sides) * Math.PI * 2)
  ),
})
const WIDE = circle(14)
const SLIM = circle(10)
const LIMB = 0
const TOE = 1
const CLAW = 2

interface Ring {
  at: Vec3
  half: number
  /** Share of the bone chain, so skin sits on the leg and not on the page. */
  along: number
}

type Girth = readonly (readonly [share: number, half: number])[]

/** Thickness from hip to foot, at whole numbers a joint. */
const FRONT: Girth = [
  [0, 58],
  [0.3, 78],
  [0.62, 66],
  [0.86, 47],
  [1.0, 48],
  [1.18, 57],
  [1.42, 53],
  [1.7, 39],
  [1.92, 32],
  [2.1, 34],
  [3, 36],
]
const HIND: Girth = [
  [0, 64],
  [0.35, 74],
  [0.75, 62],
  [0.98, 54],
  [1.16, 56],
  [1.4, 47],
  [1.72, 34],
  [1.92, 37],
  [2.04, 44],
  [2.2, 34],
  [2.5, 27],
  [2.8, 25],
  [3, 29],
]

const thicknessAt = (girth: Girth, at: number): number => {
  for (let i = 1; i < girth.length; i++) {
    const a = girth[i - 1]
    const b = girth[i]
    if (a && b && at <= b[0]) {
      const share = clamp((at - a[0]) / (b[0] - a[0]))
      return mix(a[1], b[1], share * share * (3 - 2 * share))
    }
  }
  return girth.at(-1)?.[1] ?? 1
}

const curve = (a: Vec3, b: Vec3, c: Vec3, t: number): Vec3 =>
  blend(blend(a, b, t), blend(b, c, t), t)

/** Collects the corners of all legs, anew each frame, in one list. */
export class LegMesh {
  data = new Float32Array(LEG_STRIDE * MOST)
  corners = new Uint16Array(72_000)
  /** The upper legs, so the skin beside them can be shaded. */
  readonly pressA = new Float32Array(16)
  readonly pressB = new Float32Array(16)
  count = 0
  used = 0
  private legs = 0

  clear() {
    this.pressA.fill(0)
    this.pressB.fill(0)
    this.legs = 0
    this.count = 0
    this.used = 0
  }

  add(shape: LegShape, isHind: boolean, seed: number) {
    if (shape.grown <= 0.001) return
    const { hip, knee, thick } = shape
    this.pressA.set([...hip, (isHind ? 70 : 74) * thick], this.legs * 4)
    this.pressB.set([...knee, (isHind ? 54 : 46) * thick], this.legs * 4)
    this.legs += 1
    this.limb(shape, isHind, seed)
    for (const [i, toe] of shape.toes.entries()) {
      this.toe(toe, shape, { seed: seed + i * 1.7, slim: isHind ? 0.66 : 0.94 })
    }
  }

  private limb(shape: LegShape, isHind: boolean, seed: number) {
    const { hip, knee, ankle, palm, thick, hinge, light } = shape
    const girth = isHind ? HIND : FRONT
    const joints = [hip, knee, ankle, palm]
    const rings: Ring[] = []
    const cut = 0.3
    for (let bone = 0; bone < 3; bone++) {
      const a = joints[bone]
      const b = joints[bone + 1]
      const c = joints[bone + 2]
      if (!(a && b)) continue
      const start = bone === 0 ? 0 : cut
      const stop = c ? 1 - cut : 1
      const steps = 7
      for (let i = 0; i < steps; i++) {
        const t = mix(start, stop, i / steps)
        rings.push({ at: blend(a, b, t), along: bone + t, half: 0 })
      }
      if (!c) {
        rings.push({ at: b, along: 3, half: 0 })
        continue
      }
      const before = blend(a, b, 1 - cut)
      const after = blend(b, c, cut)
      for (let i = 0; i < 8; i++) {
        const t = i / 8
        rings.push({
          at: curve(before, b, after, t),
          along: bone + 1 - cut + t * cut * 2,
          half: 0,
        })
      }
    }
    for (const ring of rings) ring.half = thicknessAt(girth, ring.along) * thick
    const start = rings[0]
    if (start) {
      const way = unit(take(hip, knee))
      const { half } = start
      for (const [far, share] of [
        [0.35, 0.92],
        [0.62, 0.72],
        [0.82, 0.42],
        [0.9, 0.04],
      ] as const) {
        rings.unshift({
          at: add(hip, way, half * far),
          half: half * share,
          along: -far * 0.35,
        })
      }
    }
    const end = rings.at(-1)
    if (end) {
      const way = unit(take(palm, ankle))
      for (const [far, share] of [
        [0.45, 0.88],
        [0.8, 0.55],
        [0.95, 0.05],
      ] as const) {
        rings.push({
          at: add(palm, way, end.half * far),
          half: end.half * share,
          along: 3 + far * 0.2,
        })
      }
    }
    this.tube(rings, { up: hinge, kind: LIMB, seed, light, wide: thick * 50 })
  }

  private toe(
    { root, knuckle, pad, bend, tip }: LegShape['toes'][number],
    { thick, light, claws }: LegShape,
    { seed, slim }: { seed: number; slim: number }
  ) {
    const up = unit(cross(take(pad, root), take(tip, pad)))
    const rings: Ring[] = []
    const steps = 10
    const middle = blend(knuckle, blend(root, pad, 0.5), -1)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const half =
        mix(25, 14, clamp(t * 1.9)) +
        7 * Math.exp(-(((t - 0.5) / 0.12) ** 2)) +
        15 * Math.exp(-(((t - 1) / 0.16) ** 2))
      rings.push({
        at: curve(root, middle, pad, t),
        half: half * thick * slim,
        along: t,
      })
    }
    const first = rings[0]
    if (first) {
      const way = unit(take(root, knuckle))
      const { half } = first
      for (const [far, share] of [
        [0.5, 0.8],
        [0.85, 0.45],
        [0.95, 0.03],
      ] as const) {
        rings.unshift({
          at: add(root, way, half * far),
          half: half * share,
          along: 0,
        })
      }
    }
    const onward = unit(take(pad, knuckle))
    for (const [far, share] of [
      [10, 0.92],
      [19, 0.66],
      [25, 0.05],
    ] as const) {
      rings.push({
        at: add(pad, onward, far * thick * slim),
        half: 29 * thick * slim * share,
        along: 1 + far * 0.01,
      })
    }
    this.tube(rings, { up, kind: TOE, seed, light, wide: thick * 26 })

    const claw: Ring[] = []
    const start = add(pad, unit(take(bend, pad)), 10 * thick)
    for (let i = 0; i <= 9; i++) {
      const t = i / 9
      claw.push({
        at: curve(start, bend, tip, t),
        half:
          17 * thick * slim ** 0.5 * (1 - t) ** 0.72 * (0.55 + 0.45 * claws) +
          0.4,
        along: t,
      })
    }
    this.tube(claw, { up, kind: CLAW, seed, light, wide: thick * 18 })
  }

  private tube(
    rings: readonly Ring[],
    {
      up,
      kind,
      seed,
      light,
      wide,
    }: { up: Vec3; kind: number; seed: number; light: number; wide: number }
  ) {
    const { data, corners } = this
    const { cos, sin, sides } = kind === LIMB ? WIDE : SLIM
    const first = this.count
    const total = rings.length
    if (first + total * (sides + 1) > MOST) return
    for (let i = 0; i < total; i++) {
      const ring = rings[i]
      const before = rings[Math.max(0, i - 1)]
      const after = rings[Math.min(total - 1, i + 1)]
      if (!(ring && before && after)) continue
      const wx = after.at[0] - before.at[0]
      const wy = after.at[1] - before.at[1]
      const wz = after.at[2] - before.at[2]
      const long = Math.hypot(wx, wy, wz) || 1
      const slope = clamp((after.half - before.half) / Math.max(1, long), -2, 2)
      const way: Vec3 = [wx / long, wy / long, wz / long]
      const a = across(up, way)
      const b = cross(way, a)
      const flat = 1 / Math.hypot(1, slope)
      for (let side = 0; side <= sides; side++) {
        const c = cos[side] ?? 0
        const d = sin[side] ?? 0
        const x = a[0] * c + b[0] * d
        const y = a[1] * c + b[1] * d
        const z = a[2] * c + b[2] * d
        const at = this.count * LEG_STRIDE
        data[at] = ring.at[0] + x * ring.half
        data[at + 1] = ring.at[1] + y * ring.half
        data[at + 2] = ring.at[2] + z * ring.half
        data[at + 3] = (x - way[0] * slope) * flat
        data[at + 4] = (y - way[1] * slope) * flat
        data[at + 5] = (z - way[2] * slope) * flat
        data[at + 6] = ring.along
        data[at + 7] = (side / sides) * Math.PI * 2
        data[at + 8] = kind
        data[at + 9] = seed
        data[at + 10] = light
        data[at + 11] = wide
        this.count += 1
      }
    }
    const row = sides + 1
    for (let i = 0; i < total - 1; i++) {
      for (let side = 0; side < sides; side++) {
        const p = first + i * row + side
        const q = p + row
        corners[this.used] = p
        corners[this.used + 1] = q
        corners[this.used + 2] = p + 1
        corners[this.used + 3] = p + 1
        corners[this.used + 4] = q
        corners[this.used + 5] = q + 1
        this.used += 6
      }
    }
  }
}

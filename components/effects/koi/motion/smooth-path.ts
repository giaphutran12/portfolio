import {
  clamp,
  mix,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'

const STEPS = 26
/** Pixels between two places, and how often a tight turn is opened. */
const GAP = 8
const ROUNDS = 90

/**
 * A designed path for the head: a smooth curve through a few spots, walked by
 * distance so the speed stays in the hands of the flyer. With `least` no turn is
 * tighter than that many pixels.
 */
export class SmoothPath {
  private spots: Vec[] = []
  private far: number[] = [0]

  constructor(through: readonly Vec[], least = 0) {
    for (let i = 0; i < through.length - 1; i++) {
      const b = through[i]
      const c = through[i + 1]
      if (!(b && c)) continue
      const a = through[i - 1] ?? mirror(b, c)
      const d = through[i + 2] ?? mirror(c, b)
      for (let step = 0; step < STEPS; step++) {
        this.spots.push(centripetal(a, b, c, d, step / STEPS))
      }
    }
    const last = through.at(-1)
    if (last) this.spots.push(last)
    this.measure()
    if (least > 0) this.widen(least)
  }

  /** The whole path moves along with the window. */
  shift(dx: number, dy: number) {
    this.spots = this.spots.map(([x, y, z]): Vec => [x + dx, y + dy, z])
  }

  private measure() {
    this.far = [0]
    for (let i = 1; i < this.spots.length; i++) {
      const from = this.spots[i - 1]
      const to = this.spots[i]
      if (!(from && to)) continue
      this.far.push(
        (this.far[i - 1] ?? 0) +
          Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
      )
    }
  }

  /** Opens every turn that is tighter than `least`, but keeps both ends. */
  private widen(least: number) {
    const count = Math.ceil(this.length / GAP)
    const spots = Array.from({ length: count + 1 }, (_, i) =>
      this.at((i / count) * this.length)
    )
    const reach = Math.max(2, Math.round((least * 0.5) / GAP))
    for (let round = 0; round < ROUNDS; round++) {
      for (let i = reach; i < spots.length - reach; i++) {
        const a = spots[i - reach]
        const b = spots[i]
        const c = spots[i + reach]
        if (!(a && b && c)) continue
        const first = Math.atan2(b[1] - a[1], b[0] - a[0])
        const second = Math.atan2(c[1] - b[1], c[0] - b[0])
        const turn = Math.abs(turnBetween(first, second))
        const need = clamp((turn * least) / (reach * GAP) - 1)
        if (need <= 0) continue
        const by = need * 0.5
        spots[i] = [
          mix(b[0], (a[0] + c[0]) / 2, by),
          mix(b[1], (a[1] + c[1]) / 2, by),
          b[2],
        ]
      }
    }
    this.spots = spots
    this.measure()
  }

  get length() {
    return this.far.at(-1) ?? 0
  }

  /** How much the way turns within the next stretch, in radians. */
  turnAt(distance: number, stretch: number): number {
    const a = this.at(distance)
    const b = this.at(distance + stretch / 2)
    const c = this.at(distance + stretch)
    const first = Math.atan2(b[1] - a[1], b[0] - a[0])
    const second = Math.atan2(c[1] - b[1], c[0] - b[0])
    return Math.abs(turnBetween(first, second)) * 2
  }

  at(distance: number): Vec {
    const { far, spots } = this
    const want = clamp(distance, 0, this.length)
    let low = 0
    let high = far.length - 1
    while (high - low > 1) {
      const half = (low + high) >> 1
      if ((far[half] ?? 0) <= want) low = half
      else high = half
    }
    const from = spots[low]
    const to = spots[high]
    if (!(from && to)) return [0, 0, 0]
    const start = far[low] ?? 0
    const share = clamp((want - start) / ((far[high] ?? 0) - start || 1))
    return [
      mix(from[0], to[0], share),
      mix(from[1], to[1], share),
      mix(from[2], to[2], share),
    ]
  }
}

const mirror = (at: Vec, other: Vec): Vec => [
  2 * at[0] - other[0],
  2 * at[1] - other[1],
  2 * at[2] - other[2],
]

/** A curve that does not loop or overshoot when spots stand unevenly. */
function centripetal(a: Vec, b: Vec, c: Vec, d: Vec, t: number): Vec {
  const gap = (p: Vec, q: Vec) =>
    Math.max(1e-3, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])) ** 0.5
  const ta = 0
  const tb = ta + gap(a, b)
  const tc = tb + gap(b, c)
  const td = tc + gap(c, d)
  const now = mix(tb, tc, t)
  const lerp = (p: Vec, q: Vec, from: number, to: number): Vec => {
    const share = (now - from) / (to - from)
    return [
      mix(p[0], q[0], share),
      mix(p[1], q[1], share),
      mix(p[2], q[2], share),
    ]
  }
  const ab = lerp(a, b, ta, tb)
  const bc = lerp(b, c, tb, tc)
  const cd = lerp(c, d, tc, td)
  return lerp(lerp(ab, bc, ta, tc), lerp(bc, cd, tb, td), tb, tc)
}

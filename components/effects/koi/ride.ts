import { clamp, mix } from './numbers'
import type { Vec } from './sculpt/clay'

const STEPS = 26

/**
 * A designed path for the head: a smooth curve through a few spots, walked by
 * distance so the speed stays in the hands of the flyer.
 */
export class Ride {
  private spots: Vec[] = []
  private far: number[] = [0]

  constructor(through: readonly Vec[]) {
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
    for (let i = 1; i < this.spots.length; i++) {
      const from = this.spots[i - 1]
      const to = this.spots[i]
      if (!(from && to)) continue
      this.far.push(
        (this.far[i - 1] ?? 0) + Math.hypot(to[0] - from[0], to[1] - from[1])
      )
    }
  }

  get length() {
    return this.far.at(-1) ?? 0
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

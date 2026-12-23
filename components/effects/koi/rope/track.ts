import { clamp, mix } from '@/components/effects/koi/numbers'

/** One place on the way the body lies along, from the head to the tail. */
export interface Spot {
  x: number
  y: number
  /** Toward the eye. Only says what lies in front of what. */
  z: number
  /** Half the width the body has here once it is grown. */
  half: number
  /**
   * Where the back points, in degrees: 0 to the left of someone walking to the
   * tail, 90 at the eye, -90 away from it.
   */
  roll: number
  /** 1 close to us, 0 lost in the dark. */
  light: number
}

export type Row = readonly [
  x: number,
  y: number,
  half: number,
  roll: number,
  z: number,
  light: number,
]

const FINE = 14

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b +
    (c - a) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (3 * b - a - 3 * c + d) * t * t * t)

/** A smooth way through a few spots, read by distance from its start. */
export class Track {
  readonly spots: Spot[] = []
  private far: number[] = [0]

  constructor(rows: readonly Row[]) {
    const read = (i: number, part: number) =>
      rows[clamp(i, 0, rows.length - 1)]?.[part] ?? 0
    for (let i = 0; i < rows.length - 1; i++) {
      for (let step = 0; step < FINE; step++) {
        const t = step / FINE
        const at = (part: number) =>
          spline(
            read(i - 1, part),
            read(i, part),
            read(i + 1, part),
            read(i + 2, part),
            t
          )
        const plain = (part: number) =>
          mix(read(i, part), read(i + 1, part), t * t * (3 - 2 * t))
        this.spots.push({
          x: at(0),
          y: at(1),
          half: Math.max(0.3, plain(2)),
          roll: at(3),
          z: plain(4),
          light: plain(5),
        })
      }
    }
    const last = rows.length - 1
    this.spots.push({
      x: read(last, 0),
      y: read(last, 1),
      half: read(last, 2),
      roll: read(last, 3),
      z: read(last, 4),
      light: read(last, 5),
    })
    this.measure()
  }

  private measure() {
    this.far = [0]
    for (let i = 1; i < this.spots.length; i++) {
      const a = this.spots[i - 1]
      const b = this.spots[i]
      if (!(a && b)) continue
      this.far.push((this.far[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y))
    }
  }

  get length() {
    return this.far.at(-1) ?? 0
  }

  /** Reads into `into`, so nothing is made anew sixty times a second. */
  read(distance: number, into: Spot): Spot {
    const { far, spots } = this
    const want = clamp(distance, 0, this.length)
    let low = 0
    let high = far.length - 1
    while (high - low > 1) {
      const half = (low + high) >> 1
      if ((far[half] ?? 0) <= want) low = half
      else high = half
    }
    const a = spots[low]
    const b = spots[high]
    if (!(a && b)) return into
    const start = far[low] ?? 0
    const share = clamp((want - start) / ((far[high] ?? 0) - start || 1))
    into.x = mix(a.x, b.x, share)
    into.y = mix(a.y, b.y, share)
    into.z = mix(a.z, b.z, share)
    into.half = mix(a.half, b.half, share)
    into.roll = mix(a.roll, b.roll, share)
    into.light = mix(a.light, b.light, share)
    return into
  }

  /** Distance from the start to the place on the way nearest to a point. */
  nearest(x: number, y: number, from = 0, to = this.length): number {
    let best = from
    let least = Number.POSITIVE_INFINITY
    for (const [i, spot] of this.spots.entries()) {
      const far = this.far[i] ?? 0
      if (far < from || far > to) continue
      const gap = Math.hypot(spot.x - x, spot.y - y)
      if (gap < least) {
        least = gap
        best = far
      }
    }
    return best
  }
}

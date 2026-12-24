import {
  clamp,
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'

/** Pixels between two spots of a line, once it is drawn out. */
const STEP = 12
/** A bend is measured over so many spots to either side. */
const REACH = 5
/** How hard he brakes before a bend, pixels a second squared. */
const BRAKES = 1000

/** One value of a smooth curve through four, between the second and third. */
const between = (a: number, b: number, c: number, d: number, t: number) =>
  b +
  0.5 *
    t *
    (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))

/** A smooth line through all the spots, in short even strides. */
function drawnOut(spots: readonly Point[]): Point[] {
  const fine: Point[] = []
  const at = (i: number) => spots[clamp(i, 0, spots.length - 1)] as Point
  for (let i = 0; i < spots.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    const parts = Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 4)
    for (let part = 0; part < parts; part++) {
      const t = part / parts
      fine.push({
        x: between(a.x, b.x, c.x, d.x, t),
        y: between(a.y, b.y, c.y, d.y, t),
      })
    }
  }
  const even = fine.slice(0, 1)
  for (const spot of fine) {
    const last = even.at(-1)
    if (last && Math.hypot(spot.x - last.x, spot.y - last.y) >= STEP) {
      even.push(spot)
    }
  }
  return even
}

/** The line the pearl draws in the air, and how fast one can fly along it. */
export class PearlLine {
  readonly spots: readonly Point[]
  /** The circle each spot lies on, in pixels. */
  private readonly bends: number[]

  constructor(spots: readonly Point[]) {
    this.spots = drawnOut(spots)
    this.bends = this.spots.map((_, i) => this.bendAt(i))
  }

  get length(): number {
    return (this.spots.length - 1) * STEP
  }

  at(far: number): Point {
    const i = clamp(Math.round(far / STEP), 0, this.spots.length - 1)
    return this.spots[i] ?? { x: 0, y: 0 }
  }

  /** The way it runs there. */
  wayAt(far: number): number {
    const from = this.at(far - STEP)
    const to = this.at(far + STEP)
    return Math.atan2(to.y - from.y, to.x - from.x)
  }

  private bendAt(i: number): number {
    /** At its two ends a line has no bend of its own. */
    const inner = clamp(i, REACH + 1, this.spots.length - REACH - 2)
    const far = inner * STEP
    const reach = REACH * STEP
    const turn = turnBetween(this.wayAt(far - reach), this.wayAt(far + reach))
    return (2 * reach) / Math.max(1e-3, Math.abs(turn))
  }

  /** The fastest he may be there and still get round every bend to come. */
  fastest(far: number, turn: number): number {
    let most = Number.POSITIVE_INFINITY
    const first = Math.max(0, Math.round(far / STEP))
    for (let i = first; i < Math.min(first + 60, this.bends.length); i++) {
      const round = turn * (this.bends[i] ?? 0)
      const ahead = Math.max(0, i * STEP - far)
      most = Math.min(most, Math.sqrt(round * round + 2 * BRAKES * ahead))
    }
    return most
  }
}

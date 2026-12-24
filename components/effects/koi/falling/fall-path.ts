import { ropeAt } from '@/components/effects/koi/body/growth'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import {
  CLIMB,
  DEPTH,
  type Draft,
  FULL_UNIT,
  LEG_SPOTS,
  type Place,
  trackRows,
} from './fall-drawing'

/** Size by distance at the start of the coil, and on all of the way there. */
const FAR = 0.3

function averaged(
  line: Float64Array,
  reachAt: (i: number) => number
): Float64Array {
  const sums = new Float64Array(line.length + 1)
  for (const [i, value] of line.entries()) sums[i + 1] = (sums[i] ?? 0) + value
  return line.map((_, i) => {
    const from = Math.max(0, i - reachAt(i))
    const to = Math.min(line.length, i + reachAt(i) + 1)
    return ((sums[to] ?? 0) - (sums[from] ?? 0)) / (to - from)
  })
}

/** A value between two places of a line. */
function mixAt(line: Float64Array, place: number): number {
  const i = Math.min(line.length - 2, Math.floor(place))
  return mix(line[i] ?? 0, line[i + 1] ?? 0, place - i)
}

export const newPlace = (): Place => ({
  x: 0,
  y: 0,
  z: 0,
  roll: 0,
  perspective: 1,
  faded: 0,
})

/**
 * The one track. It climbs the water in long bends, turns over the top, runs
 * on, and goes through every place the finished dragon lies on, tail first.
 * The head rides it, and the body is always the piece of track behind the
 * head. There is nothing else it could be, so there is always one rope.
 */
export class FallPath {
  readonly count: number
  /** Index of the tip of the tail and of the neck in the finished pose. */
  readonly tip: number
  readonly neck: number
  readonly x: Float64Array
  readonly y: Float64Array
  readonly z: Float64Array
  readonly roll: Float64Array
  perspective: Float64Array
  readonly faded: Float64Array
  readonly face: Float64Array
  /** Distance ridden, in pixels of something near the eye. */
  readonly far: Float64Array
  /** Half the width the drawing asks for, 0 where it asks nothing. */
  readonly halves: Float64Array

  constructor() {
    const rows = trackRows()
    const count = rows.length
    const isPosed = ({ half }: Draft) => half > 0
    const tip = rows.findIndex(isPosed)
    this.count = count
    this.tip = tip
    this.neck = rows.findLastIndex(isPosed) + 1
    const column = (read: (row: Draft) => number) =>
      Float64Array.from(rows, read)
    const smoothReach = (i: number) =>
      i < 8 || i >= count - 24
        ? 0
        : Math.round(mix(4, 15, rise(tip + 150, tip + 420, i)))
    const smoothColumn = (read: (row: Draft) => number) =>
      [1, 2, 3].reduce((line) => averaged(line, smoothReach), column(read))
    this.x = smoothColumn(({ x }) => x)
    this.y = smoothColumn(({ y }) => y)
    this.z = column(({ z }) => z * DEPTH)
    this.roll = column(({ roll }) => roll)
    this.faded = column(({ faded }) => faded)
    this.perspective = new Float64Array(count).fill(FAR)
    this.halves = column(({ half }) => half)
    this.face = this.turnedFace()
    this.far = new Float64Array(count)
    this.swingTheClimb(rows)
    this.measure()
  }

  /** The rest of the work, in small slices. */
  *finish(): Generator<void> {
    for (let round = 0; round < 9; round++) {
      this.sizeByDistance()
      yield
    }
  }

  private swingTheClimb(rows: readonly Draft[]) {
    const { x, y } = this
    const { top, swing, bend } = CLIMB
    for (const [i, row] of rows.entries()) {
      const strength = rise(top + 10, top + 190, row.y)
      if (strength === 0) return
      const phase = ((y[i] ?? 0) / bend) * 2 * Math.PI
      x[i] = (x[i] ?? 0) + strength * swing * Math.sin(phase)
    }
  }

  /** Share of the finished body between the neck and this place. */
  private shareAt(i: number): number {
    return (this.neckDistance - (this.far[i] ?? 0)) / this.finishedDistance
  }

  /** Size by distance that gives the body the width of the drawing here. */
  private drawnPerspectiveAt(i: number): number {
    const half = this.halves[i]
    if (!half) return this.perspective[i] ?? 1
    const width = FULL_UNIT * Math.max(0.05, ropeAt(this.shareAt(i)))
    return clamp(half / width, 0.16, 1)
  }

  private sizeByDistance() {
    const { neck, tip } = this
    const first = this.drawnPerspectiveAt(tip)
    const last = this.drawnPerspectiveAt(neck)
    const sized = this.perspective.map((_, i) => {
      if (i < tip) return mix(FAR, first, rise(tip - 60, tip, i))
      if (i > neck) return mix(last, last * 1.16, rise(neck, neck + 260, i))
      return this.drawnPerspectiveAt(i)
    })
    this.perspective = averaged(sized, () => 24)
    this.measure()
  }

  /**
   * Turn of the head at each place. It follows the body until the last bend.
   * There it goes over its back, so nobody ever sees it from below.
   */
  private turnedFace(): Float64Array {
    const { roll } = this
    const from = this.nearest(1240, 1052)
    const to = this.nearest(1300, 505)
    const start = roll[from] ?? 0
    return roll.map((own, i) => {
      if (i < from) return own
      const upright = (roll[Math.max(i, to)] ?? 0) + Math.PI * 2
      return mix(start, upright, rise(from, to, i))
    })
  }

  private measure() {
    const { far, perspective, x, y } = this
    for (let i = 1; i < this.count; i++) {
      const gap = Math.hypot(
        (x[i] ?? 0) - (x[i - 1] ?? 0),
        (y[i] ?? 0) - (y[i - 1] ?? 0)
      )
      far[i] =
        (far[i - 1] ?? 0) +
        gap / (((perspective[i] ?? 1) + (perspective[i - 1] ?? 1)) / 2)
    }
  }

  /** Index of the place at a distance ridden, with the share to the next. */
  private placeAt(distance: number): number {
    const { far, count } = this
    let low = 0
    let high = count - 1
    while (high - low > 1) {
      const half = (low + high) >> 1
      if ((far[half] ?? 0) <= distance) low = half
      else high = half
    }
    const start = far[low] ?? 0
    return low + clamp((distance - start) / ((far[high] ?? 0) - start || 1))
  }

  read(distance: number, into: Place = newPlace()): Place {
    const place = this.placeAt(distance)
    into.x = mixAt(this.x, place)
    into.y = mixAt(this.y, place)
    into.z = mixAt(this.z, place)
    into.roll = mixAt(this.roll, place)
    into.perspective = mixAt(this.perspective, place)
    into.faded = mixAt(this.faded, place)
    return into
  }

  /** Turn of the head when it is here. */
  faceAt(distance: number): number {
    return mixAt(this.face, this.placeAt(distance))
  }

  /** Distance ridden at a share of the way through the pose, on the sheet. */
  coilAt(share: number): number {
    return mixAt(this.far, mix(this.tip, this.neck, clamp(share)))
  }

  get neckDistance() {
    return this.far[this.neck] ?? 0
  }

  get tipDistance() {
    return this.far[this.tip] ?? 0
  }

  private get finishedDistance() {
    return this.neckDistance - this.tipDistance
  }

  /** Length of the finished body, in units. */
  get length() {
    return this.finishedDistance / FULL_UNIT
  }

  /** Distance ridden to the place on the climb at this height. */
  climbTo(y: number) {
    let i = 0
    while (i < this.tip && (this.y[i] ?? 0) > y) i++
    return this.far[i] ?? 0
  }

  /** The place of the finished pose nearest to a spot on the sheet. */
  nearest(x: number, y: number): number {
    let best = this.neck
    let least = Number.POSITIVE_INFINITY
    for (let i = this.tip; i <= this.neck; i++) {
      const gap = Math.hypot((this.x[i] ?? 0) - x, (this.y[i] ?? 0) - y)
      if (gap < least) {
        least = gap
        best = i
      }
    }
    return best
  }

  /** Where the four legs sit, as shares of the body from the neck. */
  seats(): number[] {
    return LEG_SPOTS.map(([x, y]) => this.shareAt(this.nearest(x, y)))
  }
}

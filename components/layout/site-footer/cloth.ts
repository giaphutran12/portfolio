import { ease, mix, mixSquare } from './numbers'
import { StepClock } from './step-clock'
import {
  along,
  between,
  dot,
  lengthOf,
  NUMBERS,
  normalTo,
  placeAt,
  pointAt,
  type Vector,
} from './vector'

/** Points along the flag from the pole, and points down it. */
export const ACROSS = 24
export const DOWN = 17
/** How long the flag is. Its height is 1. */
export const LENGTH = 0.86
/** The pole leans: so much further right for each height further down. */
export const LEAN = 0.036
/** The rows tied to the pole. Below the last one the cloth is loose. */
export const TIED = [0, 2, 4, 6, 8] as const
/** The lower corner has only a slack cord to a ring on the pole, so long. */
export const CORD = 0.2
export const RING: Vector = [LEAN * 1.02, 1.02, 0]

const STEP_SECONDS = 1 / 240
const MOST_STEPS = 12
/** It has to blow for a while first, a little in every picture. */
const SETTLING_PICTURES = 30
const STEPS_A_PICTURE = 24
const ROUNDS = 5
const REST: Vector = [0, 0, 0]
const WEIGHT: Vector = [0, 5, 0]
const WIND = 6.2
const LEAST_GUST = 0.12
/** The wind blows along the picture and a little into it. */
const HEADING = { x: -0.85, z: -0.53 } as const
/** How hard wind pushes on a face, and how much it drags along one. */
const PUSH = 5
const RUB = 1.15
const KEEP = 0.9975
const THREAD = LENGTH / (ACROSS - 1)
const ROW = 1 / (DOWN - 1)
/** Linen gives so much and no more. */
const LONGEST_THREAD = THREAD * 1.05

/** Stiff along the threads, softer on the slant, softest against a fold. */
const TIES = [
  { right: 1, below: 1, pull: 0.6 },
  { right: -1, below: 1, pull: 0.6 },
  { right: 2, below: 0, pull: 0.05 },
  { right: 0, below: 2, pull: 0.05 },
  { right: 0, below: 1, pull: 1 },
  { right: 1, below: 0, pull: 1 },
] as const

/** Between two points, each known by where its numbers start. */
interface Thread {
  a: number
  b: number
  rest: number
  /** How far it moves each end back. An end at a tie does not move. */
  pullA: number
  pullB: number
}

export const at = (across: number, down: number) => down * ACROSS + across
const startOf = (across: number, down: number) => at(across, down) * NUMBERS

/** Goes over a net row by row, from the pole outwards. */
export function eachPoint(
  wide: number,
  high: number,
  visit: (across: number, down: number) => void
) {
  for (let down = 0; down < high; down++) {
    for (let across = 0; across < wide; across++) visit(across, down)
  }
}

const isTied = (across: number, down: number) =>
  across === 0 && TIED.some((row) => row === down)

function weave(): Thread[] {
  const threads: Thread[] = []
  for (const { right, below, pull } of TIES) {
    const rest = Math.hypot(right * THREAD, below * ROW)
    eachPoint(ACROSS, DOWN - below, (across, down) => {
      const other = across + right
      if (other < 0 || other >= ACROSS) return
      const freeA = isTied(across, down) ? 0 : 1
      const freeB = isTied(other, down + below) ? 0 : 1
      if (freeA + freeB === 0) return
      const each = Math.fround(pull) / (freeA + freeB)
      threads.push({
        a: startOf(across, down),
        b: startOf(other, down + below),
        rest: Math.fround(rest),
        pullA: each * freeA,
        pullB: each * freeB,
      })
    })
  }
  return threads
}

/** An even number from -1 to 1 for every corner of a grid. */
function dice(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n + Math.imul(z, 1274126177), 1103515245)
  n = Math.imul(n ^ (n >>> 15), 2246822519)
  return ((n ^ (n >>> 13)) >>> 0) / 2147483648 - 1
}

/** Air that turns this way and that, without a pattern. */
function eddy(x: number, y: number, z: number): number {
  const left = Math.floor(x)
  const top = Math.floor(y)
  const near = Math.floor(z)
  const across = ease(x - left)
  const down = ease(y - top)
  const plane = (depth: number) =>
    mixSquare(
      dice(left, top, depth),
      dice(left + 1, top, depth),
      dice(left, top + 1, depth),
      dice(left + 1, top + 1, depth),
      across,
      down
    )
  return mix(plane(near), plane(near + 1), ease(z - near))
}

/** How strong the wind is: gusts, and a lull now and then. */
const gustAt = (time: number) =>
  Math.max(
    LEAST_GUST,
    0.86 + 0.75 * eddy(time * 0.36, 3.5, 0) + 0.2 * eddy(time * 1.3, 8.5, 0)
  )

/** Moves a point by a share of x y z. It runs 9 million times a minute, so no Vector. */
function shift(
  points: Float32Array,
  start: number,
  x: number,
  y: number,
  z: number,
  share: number
) {
  points[start] = (points[start] as number) + x * share
  points[start + 1] = (points[start + 1] as number) + y * share
  points[start + 2] = (points[start + 2] as number) + z * share
}

/** Gusts push along the picture, and eddies turn them up, down and sideways. */
function windAt([x, y]: Vector, gust: number, time: number): Vector {
  const strength = WIND * gust
  const drift = x + time * WIND * 0.62
  const swirl =
    eddy(drift * 2.1, y * 1.3 + x * 0.5, time * 0.9) * 0.62 +
    eddy(drift * 4.6, y * 2.4 + 40, time * 1.7) * 0.34
  const lift = eddy(drift * 1.7, y * 1.1 + 80, time * 0.8) * 0.3
  return [strength * HEADING.x, strength * lift, strength * (HEADING.z + swirl)]
}

/**
 * A flag as real cloth: a net of points that wind and weight pull on, tied to
 * the pole at x = 0 by its upper half. x runs to the right, y down, z towards
 * the viewer.
 */
export class Cloth {
  /** What to draw: where every point is right now, and the way it faces. */
  readonly points = new Float32Array(ACROSS * DOWN * NUMBERS)
  readonly normals = new Float32Array(this.points.length)
  private readonly now = new Float32Array(this.points.length)
  private readonly before = new Float32Array(this.points.length)
  private readonly outwards = weave()
  private readonly inwards = this.outwards.toReversed()
  private readonly clock = new StepClock(STEP_SECONDS, MOST_STEPS)
  private time = 0
  private picturesToSettle = SETTLING_PICTURES

  constructor() {
    eachPoint(ACROSS, DOWN, (across, down) => this.lay(across, down))
    this.before.set(this.now)
  }

  isSettling(): boolean {
    return this.picturesToSettle > 0
  }

  settle() {
    this.picturesToSettle--
    for (let i = 0; i < STEPS_A_PICTURE; i++) this.step()
  }

  move(seconds: number) {
    while (this.isSettling()) this.settle()
    this.clock.pass(seconds, () => this.step())
    this.show()
  }

  private lay(across: number, down: number) {
    const far = across * THREAD
    const low = down * ROW
    placeAt(this.now, startOf(across, down), [
      low * LEAN - far * 0.9,
      low + far * 0.2,
      -far * 0.3,
    ])
  }

  /** Between two steps, by the time that has passed since the last one. */
  private show() {
    const { points, now, before, clock } = this
    for (let i = 0; i < points.length; i++) {
      points[i] = mix(before[i] as number, now[i] as number, clock.share)
    }
    this.turnNormals(points)
  }

  private step() {
    this.time += STEP_SECONDS
    this.turnNormals(this.now)
    this.blow()
    /** Now from the pole outwards, now back to it: that spreads a pull fastest. */
    for (let round = 0; round < ROUNDS; round++) {
      this.holdCord()
      this.holdThreads(round % 2 === 0 ? this.outwards : this.inwards)
    }
    this.holdLength()
  }

  private blow() {
    const gust = gustAt(this.time)
    eachPoint(ACROSS, DOWN, (across, down) => {
      if (!isTied(across, down)) this.push(startOf(across, down), gust)
    })
  }

  private push(start: number, gust: number) {
    const { now, before, normals, time } = this
    const spot = pointAt(now, start)
    const normal = pointAt(normals, start)
    const gone = along(REST, between(pointAt(before, start), spot), KEEP)
    const wind = windAt(spot, gust, time)
    const felt = along(wind, gone, -1 / STEP_SECONDS)
    const pushed = along(WEIGHT, normal, dot(normal, felt) * (PUSH - RUB))
    const pull = along(pushed, felt, RUB)
    placeAt(before, start, spot)
    placeAt(now, start, along(along(spot, gone, 1), pull, STEP_SECONDS ** 2))
  }

  /** The cord only pulls once it is tight. */
  private holdCord() {
    this.keepNear(startOf(0, DOWN - 1), RING, CORD)
  }

  /** The last word: no thread is longer than linen goes, counted from the pole. */
  private holdLength() {
    eachPoint(ACROSS - 1, DOWN, (across, down) => {
      const anchor = pointAt(this.now, startOf(across, down))
      this.keepNear(startOf(across + 1, down), anchor, LONGEST_THREAD)
    })
  }

  private keepNear(start: number, anchor: Vector, most: number) {
    const gap = between(anchor, pointAt(this.now, start))
    const long = lengthOf(gap)
    if (long <= most) return
    placeAt(this.now, start, along(anchor, gap, most / long))
  }

  private holdThreads(threads: readonly Thread[]) {
    const { now } = this
    for (const { a, b, rest, pullA, pullB } of threads) {
      const x = (now[b] as number) - (now[a] as number)
      const y = (now[b + 1] as number) - (now[a + 1] as number)
      const z = (now[b + 2] as number) - (now[a + 2] as number)
      const tooLong = 1 - rest / (Math.sqrt(x * x + y * y + z * z) || 1)
      shift(now, a, x, y, z, tooLong * pullA)
      shift(now, b, x, y, z, -tooLong * pullB)
    }
  }

  private turnNormals(points: Float32Array) {
    const spotOf = (across: number, down: number) =>
      pointAt(points, startOf(across, down))
    eachPoint(ACROSS, DOWN, (across, down) => {
      const far = spotOf(Math.min(across + 1, ACROSS - 1), down)
      const near = spotOf(Math.max(across - 1, 0), down)
      const high = spotOf(across, Math.max(down - 1, 0))
      const low = spotOf(across, Math.min(down + 1, DOWN - 1))
      const normal = normalTo(between(far, near), between(high, low))
      placeAt(this.normals, startOf(across, down), normal)
    })
  }
}

import {
  type Frame,
  spotIn,
  wayIn,
} from '@/components/effects/koi/shared/frame'
import {
  add,
  blend,
  take,
  type Vec,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'
import { carryPoint } from './along-line'
import type { WindField } from './wind'

/**
 * Soft things: mane, beard, whiskers, tufts and the rays of fins. Each is a
 * chain of knots with weight. The root is carried by the body, the rest
 * arrives late, swings past and settles.
 */
export interface StrandPlan {
  root: Vec3
  /** Where the root sits before and after its lock has grown. */
  grows?: readonly [from: Vec3, to: Vec3]
  /** Which way it grows at the root and at the tip, in the creature's axes. */
  way: Vec3
  tip: Vec3
  /** The way at every knot, for something with a shape of its own. */
  ways?: readonly Vec3[]
  length: number
  knots: number
  /** How strongly it holds its shape, 1 for a fin ray, 0.1 for hair. */
  firm: number
  /** How strongly the water holds it, per second. */
  drag: number
}

export interface Knot {
  x: number
  y: number
  z: number
  /** Where it was a tick ago. */
  last: Vec
}

interface StrandWeather {
  growth: number
  clock: number
  /** 0 at rest, 1 at full speed: the hair flutters more. */
  rush: number
  /** Falling water takes everything soft down with it, in pixels a second. */
  flow: number
  /** The air around it, and how much of it reaches the hair, 0 to 1. */
  air: WindField
  wind: number
}

const REST_PULL = 900
const FLUTTER = 420
/** What a full wind does to loose hair, in units a second, each second. */
const BLOWS = 95
/** How much of a knot's pull its neighbour feels. Keeps long hair calm. */
const HAND_BACK = 0.86

const spotOf = ({ x, y, z }: Knot): Vec => [x, y, z]

function moveTo(knot: Knot, [x, y, z]: Vec, last = spotOf(knot)) {
  knot.x = x
  knot.y = y
  knot.z = z
  knot.last = last
}

function atReach(from: Vec, to: Vec, reach: number): Vec {
  const away = take(to, from)
  return add(from, away, reach / (Math.hypot(...away) || 1))
}

export class Strand {
  readonly plan: StrandPlan
  readonly knots: Knot[]
  phase: number
  isFresh = true

  constructor(plan: StrandPlan, phase: number) {
    this.plan = plan
    this.phase = phase
    this.knots = Array.from(
      { length: plan.knots },
      (): Knot => ({ x: 0, y: 0, z: 0, last: [0, 0, 0] })
    )
  }

  /** From knot to knot, in pixels. */
  private reachOf({ unit }: Frame, growth: number): number {
    return (this.plan.length * growth * unit) / (this.knots.length - 1)
  }

  /** Puts it in its resting shape, for a body that was just placed. */
  private settle(frame: Frame, growth: number) {
    const reach = this.reachOf(frame, growth)
    let spot = spotIn(frame, this.plan.root)
    for (const [i, knot] of this.knots.entries()) {
      if (i > 0) spot = add(spot, this.restWay(frame, i), reach)
      moveTo(knot, spot, spot)
    }
    this.isFresh = false
  }

  private restWay(frame: Frame, i: number): Vec {
    const { way, tip, ways } = this.plan
    const share = i / (this.knots.length - 1)
    return wayIn(frame, ways?.[i] ?? blend(way, tip, share))
  }

  step(frame: Frame, seconds: number, weather: StrandWeather) {
    if (this.isFresh) {
      this.settle(frame, weather.growth)
      return
    }
    const reach = this.reachOf(frame, weather.growth)
    let before: Knot | null = null
    for (const [i, knot] of this.knots.entries()) {
      if (before) {
        const rest = add(spotOf(before), this.restWay(frame, i), reach)
        const pushed = this.pushed(i, rest, frame.unit, seconds, weather)
        const kept = atReach(spotOf(before), pushed, reach)
        moveTo(knot, kept)
        /** The knot before gives way by a part of what this one was held back. */
        if (i > 1) {
          before.last = add(before.last, take(kept, pushed), HAND_BACK)
        }
      } else moveTo(knot, spotIn(frame, this.plan.root))
      before = knot
    }
  }

  /** Where its own swing, its shape, the water and the wind take a knot. */
  private pushed(
    i: number,
    rest: Vec,
    unit: number,
    seconds: number,
    weather: StrandWeather
  ): Vec {
    const { firm, drag } = this.plan
    const knot = this.knots[i] as Knot
    const spot = spotOf(knot)
    const share = i / (this.knots.length - 1)
    const keep = Math.exp(-seconds * drag)
    const hold = REST_PULL * firm * (1.05 - share) ** 1.6 * seconds ** 2
    const swung = add(spot, take(spot, knot.last), keep)
    const [x, y, z] = add(swung, take(rest, spot), hold)
    const fall = weather.flow * seconds * (1 - keep)
    const shaken = this.shaken(share, spot, unit, weather)
    return add([x, y + fall, z], shaken, seconds ** 2)
  }

  /** What its flutter and the wind do to its speed, each second. */
  private shaken(
    share: number,
    [x, y]: Vec,
    unit: number,
    { clock, rush, air, wind }: StrandWeather
  ): Vec {
    const { phase, plan } = this
    const sway = FLUTTER * (0.25 + rush) * share * (1 - plan.firm * 0.8)
    const beat = clock * (2.1 + rush * 3) - share * 4.2 + phase
    const caught = (0.3 + 0.7 * share) * (1 - plan.firm * 0.45)
    const push = BLOWS * wind * unit * caught
    const blown = air.at(x, y)
    return [
      Math.sin(beat) * sway + blown.x * push,
      Math.cos(beat * 0.83 + phase) * sway + blown.y * push,
      Math.sin(beat * 0.61 + phase * 2) * sway,
    ]
  }

  /** Moves everything at once, size and place, without shaking it. */
  carry(by: number, dx: number, dy: number) {
    for (const knot of this.knots) {
      const [x, y, z] = knot.last
      knot.last = [x * by + dx, y * by + dy, z * by]
      carryPoint(knot, by, dx, dy)
      knot.z *= by
    }
  }
}

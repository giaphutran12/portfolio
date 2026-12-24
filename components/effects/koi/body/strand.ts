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
  px: number
  py: number
  pz: number
}

export interface StrandWeather {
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

function moveTo(knot: Knot, [x, y, z]: Vec) {
  const { x: px, y: py, z: pz } = knot
  Object.assign(knot, { x, y, z, px, py, pz })
}

function atReach(from: Vec, to: Vec, reach: number): Vec {
  const away = take(to, from)
  return add(from, away, reach / (Math.hypot(...away) || 1))
}

/** The knot before gives way by a part of what the length took from this one. */
function handBack(before: Knot, pushed: Vec, kept: Vec) {
  before.px += (kept[0] - pushed[0]) * HAND_BACK
  before.py += (kept[1] - pushed[1]) * HAND_BACK
  before.pz += (kept[2] - pushed[2]) * HAND_BACK
}

export class Strand {
  readonly plan: StrandPlan
  readonly knots: Knot[]
  phase: number
  isFresh = true

  constructor(plan: StrandPlan, phase: number) {
    this.plan = plan
    this.phase = phase
    this.knots = Array.from({ length: plan.knots }, () => ({
      x: 0,
      y: 0,
      z: 0,
      px: 0,
      py: 0,
      pz: 0,
    }))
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
      const [x, y, z] = spot
      Object.assign(knot, { x, y, z, px: x, py: y, pz: z })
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
        if (i > 1) handBack(before, pushed, kept)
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
    { clock, rush, flow, air, wind }: StrandWeather
  ): Vec {
    const { knots, phase, plan } = this
    const { firm, drag } = plan
    const { x, y, z, px, py, pz } = knots[i] as Knot
    const share = i / (knots.length - 1)
    const squared = seconds * seconds
    const keep = Math.exp(-seconds * drag)
    const hold = REST_PULL * firm * (1.05 - share) ** 1.6 * squared
    const sway = FLUTTER * (0.25 + rush) * share * (1 - firm * 0.8) * squared
    const beat = clock * (2.1 + rush * 3) - share * 4.2 + phase
    const blown = air.at(x, y)
    const caught = (0.3 + 0.7 * share) * (1 - firm * 0.45)
    const push = BLOWS * wind * unit * caught * squared
    const fall = flow * seconds * (1 - keep)
    return [
      x +
        (x - px) * keep +
        (rest[0] - x) * hold +
        Math.sin(beat) * sway +
        blown.x * push,
      y +
        (y - py) * keep +
        fall +
        (rest[1] - y) * hold +
        Math.cos(beat * 0.83 + phase) * sway +
        blown.y * push,
      z +
        (z - pz) * keep +
        (rest[2] - z) * hold +
        Math.sin(beat * 0.61 + phase * 2) * sway,
    ]
  }

  /** Moves everything at once, size and place, without shaking it. */
  carry(by: number, dx: number, dy: number) {
    for (const knot of this.knots) {
      knot.x = knot.x * by + dx
      knot.px = knot.px * by + dx
      knot.y = knot.y * by + dy
      knot.py = knot.py * by + dy
      knot.z *= by
      knot.pz *= by
    }
  }
}

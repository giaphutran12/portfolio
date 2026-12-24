import {
  type Frame,
  plus,
  spotIn,
  wayIn,
} from '@/components/effects/koi/shared/frame'
import type { Point } from '@/components/effects/koi/shared/numbers'
import type { Vec, Vec3 } from '@/components/effects/koi/shared/vectors'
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

const REST_PULL = 900
const FLUTTER = 420
/** What a full wind does to loose hair, in units a second, each second. */
const BLOWS = 95
/** Reused for every knot. */
const breeze: Point = { x: 0, y: 0 }
/** How much of a knot's pull its neighbour feels. Keeps long hair calm. */
const HAND_BACK = 0.86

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

  /** Puts it in its resting shape, for a body that was just placed. */
  settle(frame: Frame, growth: number) {
    const { plan, knots } = this
    let here = spotIn(frame, plan.root)
    const step = (plan.length * growth * frame.unit) / (knots.length - 1)
    for (const [i, knot] of knots.entries()) {
      if (i > 0) here = plus(here, this.restWay(frame, i), step)
      knot.x = knot.px = here[0]
      knot.y = knot.py = here[1]
      knot.z = knot.pz = here[2]
    }
    this.isFresh = false
  }

  private restWay(frame: Frame, index: number): Vec {
    const { way, tip, ways } = this.plan
    const own = ways?.[index]
    if (own) return wayIn(frame, own)
    const share = index / (this.knots.length - 1)
    return wayIn(frame, [
      way[0] + (tip[0] - way[0]) * share,
      way[1] + (tip[1] - way[1]) * share,
      way[2] + (tip[2] - way[2]) * share,
    ])
  }

  step(
    frame: Frame,
    seconds: number,
    { growth = 1, clock = 0, rush = 0, flow = 0, air, wind = 0 }: StrandWeather
  ) {
    if (this.isFresh) {
      this.settle(frame, growth)
      return
    }
    const { plan, knots, phase } = this
    const reach = (plan.length * growth * frame.unit) / (knots.length - 1)
    const keep = Math.exp(-seconds * plan.drag)
    const root = spotIn(frame, plan.root)
    let before: Knot | null = null
    for (const [i, knot] of knots.entries()) {
      if (!before) {
        knot.px = knot.x
        knot.py = knot.y
        knot.pz = knot.z
        knot.x = root[0]
        knot.y = root[1]
        knot.z = root[2]
        before = knot
        continue
      }
      const share = i / (knots.length - 1)
      const [wx, wy, wz] = this.restWay(frame, i)
      const hold =
        REST_PULL * plan.firm * (1.05 - share) ** 1.6 * seconds * seconds
      const sway =
        FLUTTER *
        (0.25 + rush) *
        share *
        (1 - plan.firm * 0.8) *
        seconds *
        seconds
      const beat = clock * (2.1 + rush * 3) - share * 4.2 + phase
      const vx = (knot.x - knot.px) * keep
      const vy = (knot.y - knot.py) * keep + flow * seconds * (1 - keep)
      const vz = (knot.z - knot.pz) * keep
      const ox = knot.x
      const oy = knot.y
      const oz = knot.z
      let x = ox + vx + (before.x + wx * reach - ox) * hold
      let y = oy + vy + (before.y + wy * reach - oy) * hold
      let z = oz + vz + (before.z + wz * reach - oz) * hold
      x += Math.sin(beat) * sway
      y += Math.cos(beat * 0.83 + phase) * sway
      z += Math.sin(beat * 0.61 + phase * 2) * sway
      if (air && wind > 0) {
        air.at(ox, oy, breeze)
        const push =
          BLOWS *
          wind *
          frame.unit *
          (0.3 + 0.7 * share) *
          (1 - plan.firm * 0.45) *
          seconds *
          seconds
        x += breeze.x * push
        y += breeze.y * push
      }

      const dx = x - before.x
      const dy = y - before.y
      const dz = z - before.z
      const far = Math.hypot(dx, dy, dz) || 1
      const fit = reach / far
      knot.x = before.x + dx * fit
      knot.y = before.y + dy * fit
      knot.z = before.z + dz * fit
      knot.px = ox
      knot.py = oy
      knot.pz = oz
      if (i > 1) {
        before.px += (knot.x - x) * HAND_BACK
        before.py += (knot.y - y) * HAND_BACK
        before.pz += (knot.z - z) * HAND_BACK
      }
      before = knot
    }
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

export interface StrandWeather {
  growth?: number
  clock?: number
  /** 0 at rest, 1 at full speed: the hair flutters more. */
  rush?: number
  /** Falling water takes everything soft down with it, in pixels a second. */
  flow?: number
  /** The air around it, and how much of it reaches the hair, 0 to 1. */
  air?: WindField | undefined
  wind?: number
}

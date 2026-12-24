import { clamp, mix } from '@/components/effects/koi/shared/numbers'
import {
  type Axes,
  across,
  add,
  blend,
  from,
  size,
  spin,
  take,
  unit,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'
import type { AnimalBody } from './animal-body'
import type { LegGrowth } from './growth'
import {
  between,
  flattened,
  type Held,
  type Hold,
  type Leg,
  type LegShape,
  type Stance,
  seatOf,
} from './leg'

const DEGREE = Math.PI / 180

interface AirStance {
  thigh: Vec3
  knee: number
}
/** Legs in flight lie back along the body, loosely bent. */
const AIR: Record<'front' | 'hind', AirStance> = {
  front: { thigh: [0.66, -0.6, 0.44], knee: 52 },
  hind: { thigh: [0.5, -0.66, 0.52], knee: 56 },
}
/** In a dive they lie back almost straight. */
const TUCKED: AirStance = { thigh: [0.94, -0.26, 0.22], knee: 20 }
/** A foot keeps this far from the skin, in half widths of the body. */
const CLEAR = 0.22
/** The second leg of a pair follows the first so closely, in radians. */
const PAIR = 0.3
/** Farthest a leg in the air is turned away from the body in one tick. */
const DODGE = 0.03

/** How hard the legs row, and how far they are laid back, both 0 to 1. */
interface Rowing {
  pace: number
  tuck: number
}

interface PlacedLeg {
  leg: Leg
  hold: Hold
  seat: Axes
  stance: Stance
  held: Held
  share: number
}

const airStance = ({ plan, drawn, rest }: Leg, tuck: number): Stance => {
  const { thigh, knee } = plan.isHind ? AIR.hind : AIR.front
  return {
    thigh: unit(blend(thigh, TUCKED.thigh, tuck)),
    hinge: [0, 0, drawn.hinge[2] < 0 ? -1 : 1],
    knee: mix(knee, TUCKED.knee, tuck),
    foot: rest.foot,
  }
}

function stepToward(last: Vec3, wanted: Vec3, most: number): Vec3 {
  const change = take(wanted, last)
  const distance = size(change)
  return distance <= most ? wanted : add(last, change, most / distance)
}

/**
 * How far the ankle and the foot are from the nearest skin, and the way that
 * leads away from it. Below 0 they are inside the body.
 */
export function gapToSkin(
  { spine, halves }: AnimalBody,
  { ankle, palm, toes }: LegShape,
  share: number
): { gap: number; way: Vec3 } {
  let gap = Number.POSITIVE_INFINITY
  let way: Vec3 = [0, 0, 1]
  const spots = [ankle, palm, ...toes.map(({ knuckle }) => knuckle)]
  for (let i = 0; i < spine.length; i += 2) {
    const skin = spine[i]
    if (!skin) continue
    const half = halves[i] ?? 0
    for (const [x, y, z] of spots) {
      const [dx, dy, dz] = [x - skin.x, y - skin.y, z - skin.z]
      const here = Math.sqrt(dx * dx + dy * dy + dz * dz) - half
      if (here >= gap) continue
      gap = here
      const isNear = Math.abs(i / (spine.length - 1) - share) < 0.12
      way = [dx, dy, isNear ? dz : dz * 3]
    }
  }
  return { gap, way: unit(way) }
}

/** The four legs of one animal: how they are held, row, and keep off the body. */
export class BodyLegs {
  private readonly body: AnimalBody
  private stroke = 0
  /** How far each leg is turned away from the body right now. */
  private readonly dodges: Vec3[] = []

  constructor(body: AnimalBody) {
    this.body = body
  }

  move(seconds: number, rowing: Rowing): LegShape[] {
    const { legs, growth } = this.body
    this.stroke += seconds * mix(1, 3.4, rowing.pace)
    return legs.flatMap((leg, i) => {
      const legGrowth = growth.legs[i]
      if (!legGrowth || legGrowth.grown <= 0.001) return []
      this.place(i, this.placedLeg(leg, i, legGrowth, rowing))
      return [leg.shape]
    })
  }

  /**
   * All four legs are of one size, whatever the body is where they grow: it is
   * thinner and farther from the eye behind. Half a body's width, in pixels.
   */
  private get commonHalf(): number {
    const { body } = this
    return Math.sqrt(body.halfAt(body.seatOf(0)) * body.halfAt(body.seatOf(2)))
  }

  private placedLeg(
    leg: Leg,
    i: number,
    legGrowth: LegGrowth,
    rowing: Rowing
  ): PlacedLeg {
    const { loose } = legGrowth
    const share = this.body.seatOf(i)
    const hold = this.body.holdAt(share)
    const seat = seatOf(hold, leg.plan.flank)
    const stance = this.rowingStance(leg, i, loose, rowing)
    const half = mix(hold.half, this.commonHalf, clamp(loose))
    const held = {
      ...legGrowth,
      grip: loose * (0.3 + 0.3 * Math.sin(this.stroke + i * 1.9)),
      scale: half / leg.home,
    }
    return {
      leg,
      hold,
      seat,
      stance: flattened(stance, seat, loose),
      held,
      share,
    }
  }

  private rowingStance(
    leg: Leg,
    i: number,
    loose: number,
    { pace, tuck }: Rowing
  ): Stance {
    const open = leg.plan.isHind ? 0.55 : 0.2
    const stance = between(leg.drawn, airStance(leg, tuck), loose, open)
    /** The two of a pair row together, like the feet of a landing bird. */
    const beat = this.stroke + (i % 2) * PAIR + (i > 1 ? 1.3 : 0)
    const row = loose * mix(0.45, 1, pace) * mix(1, 0.4, tuck)
    const swing = Math.sin(beat) * 12 * row * DEGREE
    const thigh = spin(stance.thigh, stance.hinge, swing)
    return {
      ...stance,
      thigh,
      hinge: across(stance.hinge, thigh),
      knee: stance.knee + Math.sin(beat + 0.9) * (3 + 11 * row) * row,
    }
  }

  /** A foot that would touch the body, any part of it, is turned away. */
  private place(i: number, placed: PlacedLeg) {
    const { leg, hold, stance, held } = placed
    leg.place(hold, stance, held)
    if (held.loose <= 0) return
    const wanted = take(this.thighOffSkin(placed), stance.thigh)
    /** The nearest skin can change from one tick to the next. The leg cannot. */
    const last = held.loose < 1 ? wanted : (this.dodges[i] ?? wanted)
    const dodge = stepToward(last, wanted, DODGE)
    this.dodges[i] = dodge
    if (dodge !== wanted) turnThigh(placed, unit(add(stance.thigh, dodge)))
  }

  private thighOffSkin(placed: PlacedLeg): Vec3 {
    const { leg, hold, seat, stance, held, share } = placed
    let { thigh } = stance
    for (let round = 0; round < 5; round++) {
      const { gap, way } = gapToSkin(this.body, leg.shape, share)
      const need = CLEAR * held.grown - gap / hold.half
      if (need <= 0) break
      thigh = unit(add(thigh, from(seat, way), clamp(need * 0.7, 0, 0.6)))
      turnThigh(placed, thigh)
    }
    return thigh
  }
}

const turnThigh = ({ leg, hold, stance, held }: PlacedLeg, thigh: Vec3) =>
  leg.place(
    hold,
    { ...stance, thigh, hinge: across(stance.hinge, thigh) },
    held
  )

import { clamp, DEGREE, mix } from '@/components/effects/koi/shared/numbers'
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
import type { AnimalBody, SpinePoint } from './animal-body'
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

interface AirStance {
  thigh: Vec3
  knee: number
}
const AIR: Record<'front' | 'hind', AirStance> = {
  front: { thigh: [0.66, -0.6, 0.44], knee: 52 },
  hind: { thigh: [0.5, -0.66, 0.52], knee: 56 },
}
const TUCKED: AirStance = { thigh: [0.94, -0.26, 0.22], knee: 20 }
const CLEAR = 0.22
const PAIR = 0.3
const DODGE = 0.03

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

const distanceTo = ({ x, y, z }: SpinePoint, spot: Vec3) =>
  Math.sqrt((spot[0] - x) ** 2 + (spot[1] - y) ** 2 + (spot[2] - z) ** 2)

export function gapToSkin(
  { spine, halves }: AnimalBody,
  { ankle, palm, toes }: LegShape,
  share: number
): { gap: number; way: Vec3 } {
  const spots = [ankle, palm, ...toes.map(({ knuckle }) => knuckle)]
  let gap = Number.POSITIVE_INFINITY
  let nearest = 0
  let touched = ankle
  for (let i = 0; i < spine.length; i += 2) {
    const skin = spine[i] as SpinePoint
    for (const spot of spots) {
      const here = distanceTo(skin, spot) - (halves[i] ?? 0)
      if (here >= gap) continue
      gap = here
      nearest = i
      touched = spot
    }
  }
  const { x, y, z } = spine[nearest] as SpinePoint
  const isAtSeat = Math.abs(nearest / (spine.length - 1) - share) < 0.12
  const [dx, dy, dz] = take(touched, [x, y, z])
  return { gap, way: unit([dx, dy, isAtSeat ? dz : dz * 3]) }
}

export class BodyLegs {
  private readonly body: AnimalBody
  private stroke = 0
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
    const rowed = this.rowingStance(leg, i, loose, rowing)
    const half = mix(hold.half, this.commonHalf, clamp(loose))
    const held = {
      ...legGrowth,
      grip: loose * (0.3 + 0.3 * Math.sin(this.stroke + i * 1.9)),
      scale: half / leg.home,
    }
    const stance = flattened(rowed, seat, loose)
    return { leg, hold, seat, stance, held, share }
  }

  private rowingStance(
    leg: Leg,
    i: number,
    loose: number,
    { pace, tuck }: Rowing
  ): Stance {
    const open = leg.plan.isHind ? 0.55 : 0.2
    const stance = between(leg.drawn, airStance(leg, tuck), loose, open)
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

  private place(i: number, placed: PlacedLeg) {
    const { leg, hold, stance, held } = placed
    leg.place(hold, stance, held)
    if (held.loose <= 0) return
    const wanted = take(this.thighOffSkin(placed), stance.thigh)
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

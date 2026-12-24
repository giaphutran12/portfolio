import type { Frame } from '@/components/effects/koi/shared/frame'
import {
  clamp,
  DEGREE,
  mix,
  rise,
} from '@/components/effects/koi/shared/numbers'
import {
  type Axes,
  across,
  add,
  blend,
  cross,
  dot,
  from,
  into,
  size,
  spin,
  take,
  unit,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'
import type { LegPlan } from './leg-drawings'
import {
  BONES,
  type Bone,
  boneAxes,
  plainAxes,
  type RestLeg,
  restLeg,
  scaled,
  TOES,
} from './leg-skeleton'

export const LIMITS = { knee: [12, 142] } as const

export interface Hold extends Frame {
  half: number
}

export interface Stance {
  thigh: Vec3
  hinge: Vec3
  knee: number
  foot: Axes
}

export interface Held {
  grown: number
  claws: number
  grip: number
  scale: number
  loose: number
}

export interface LegShape {
  leg: number
  hip: Vec3
  knee: Vec3
  ankle: Vec3
  palm: Vec3
  hinge: Vec3
  toes: { root: Vec3; knuckle: Vec3; tip: Vec3 }[]
  grown: number
  bones: Float32Array
}

export const MESH = 232
export const FOOT = 1.26

const turnedBy = (axes: Axes, by: Axes): Axes => [
  into(axes, by[0]),
  into(axes, by[1]),
  into(axes, by[2]),
]

const mixAxes = (a: Axes, b: Axes, share: number): Axes => {
  const x = unit(blend(a[0], b[0], share))
  const y = across(blend(a[1], b[1], share), x)
  return [x, y, cross(x, y)]
}

export const seatOf = ({ ahead, up, side }: Hold, flank: number): Axes => [
  scaled(ahead, -1),
  [...up],
  scaled(side, flank),
]

const angleAround = (a: Vec3, b: Vec3, axis: Vec3) =>
  Math.atan2(dot(cross(a, b), axis), dot(a, b)) / DEGREE

const limited = (stance: Stance): Stance => ({
  ...stance,
  knee: clamp(stance.knee, ...LIMITS.knee),
})

export function between(
  a: Stance,
  b: Stance,
  share: number,
  open = 0.3
): Stance {
  if (share <= 0) return a
  if (share >= 1) return b
  const lift: Vec3 = [0, 0, Math.sin(share * Math.PI) * open]
  const thigh = unit(add(blend(a.thigh, b.thigh, share), lift))
  return {
    thigh,
    hinge: across(blend(a.hinge, b.hinge, share), thigh),
    knee: mix(a.knee, b.knee, share),
    foot: mixAxes(a.foot, b.foot, share),
  }
}

export function flattened(stance: Stance, seat: Axes, by: number): Stance {
  if (by <= 0) return stance
  const thigh = into(seat, stance.thigh)
  const hinge = into(seat, stance.hinge)
  const flat = unit([thigh[0], thigh[1], thigh[2] * (1 - by * 0.5)])
  const turned = across([hinge[0], hinge[1], hinge[2] * (1 + by * 0.8)], flat)
  return { ...stance, thigh: from(seat, flat), hinge: from(seat, turned) }
}

function drawnStance({ drawn, foot }: LegPlan, seat: Axes): Stance {
  const thigh = unit(from(seat, take(drawn.knee, drawn.hip)))
  const shin = unit(from(seat, take(drawn.ankle, drawn.knee)))
  const hinge = unit(cross(thigh, shin))
  return limited({ thigh, hinge, knee: angleAround(thigh, shin, hinge), foot })
}

const AIR_SEAT: Vec3 = [0, -0.3, 0.42]
const AIR_THICK = 1.75
const AIR_LONG = 3.2

const PLAIN = plainAxes()

export class Leg {
  readonly plan: LegPlan
  readonly home: number
  readonly seat: Vec3
  readonly drawn: Stance
  readonly long: readonly [upper: number, lower: number]
  readonly rest: RestLeg
  readonly shape: LegShape

  constructor(plan: LegPlan, index: number, hold: Hold) {
    this.plan = plan
    this.home = hold.half
    this.rest = restLeg(-plan.flank)
    const { hip, knee, ankle, palm } = plan.drawn
    const seat = seatOf(hold, plan.flank)
    this.long = [size(take(knee, hip)), size(take(ankle, knee))]
    this.seat = scaled(from(seat, take(hip, hold.at)), 1 / hold.half)
    this.drawn = drawnStance(plan, seat)
    this.shape = {
      leg: index,
      hip,
      knee,
      ankle,
      palm,
      hinge: this.drawn.hinge,
      toes: [],
      grown: 1,
      bones: new Float32Array(16 * BONES),
    }
  }

  place(hold: Hold, asked: Stance, held: Held): LegShape {
    const { shape } = this
    const { upper, lower, fat } = this.sizesOf(held)
    const { thigh, hinge, knee, foot } = limited(asked)
    const seat = seatOf(hold, this.plan.flank)
    const bend = mix(LIMITS.knee[0], knee, rise(0.18, 0.9, held.grown))
    const thighWay = into(seat, thigh)
    const shinWay = into(seat, spin(thigh, hinge, bend * DEGREE))
    const hipInSeat = blend(this.seat, AIR_SEAT, held.loose)
    shape.grown = held.grown
    shape.hinge = unit(cross(thighWay, shinWay))
    shape.hip = add(hold.at, into(seat, hipInSeat), hold.half)
    const thighAxes = this.placeLongBone(0, shape.hip, thighWay, upper, fat)
    shape.knee = add(shape.hip, thighAxes[0], upper)
    const shinAxes = this.placeLongBone(1, shape.knee, shinWay, lower, fat)
    shape.ankle = add(shape.knee, shinAxes[0], lower)
    this.placeFoot(turnedBy(shinAxes, foot), fat * FOOT, held)
    return shape
  }

  private placeLongBone(
    i: 0 | 1,
    at: Vec3,
    way: Vec3,
    long: number,
    fat: number
  ): Axes {
    const axes = boneAxes(way, this.shape.hinge)
    this.writeBone(i, at, axes, long / this.rest.long[i], fat)
    return axes
  }

  private sizesOf({ scale, grown, loose }: Held) {
    const { home, long, plan } = this
    const [upper, lower] = long
    const thick = plan.thick * MESH
    const airy = mix(1, AIR_THICK / (thick / home), loose)
    const longer = mix(1, AIR_LONG / ((upper + lower) / home), loose)
    const size = scale * mix(0.12, 1, grown)
    return {
      upper: upper * size * longer,
      lower: lower * size * longer,
      fat: thick * size * airy,
    }
  }

  private placeFoot(axes: Axes, paw: number, held: Held) {
    const { rest, shape } = this
    const { ankle } = shape
    const sole = turnedBy(axes, plainAxes(-this.plan.flank))
    const onFoot = (at: Vec3) =>
      add(ankle, into(sole, take(at, rest.ankle)), paw)
    this.writeBone(2, ankle, sole, paw, paw)
    shape.palm = onFoot(rest.palm)
    shape.toes = rest.toes.map((toe, i) =>
      this.placeToe(i, onFoot(toe.root), sole, paw, held)
    )
  }

  private placeToe(
    i: number,
    root: Vec3,
    sole: Axes,
    paw: number,
    { grip, claws }: Held
  ): LegShape['toes'][number] {
    const toe = this.rest.toes[i] as RestLeg['toes'][number]
    const bent = PLAIN.map((axis) => spin(axis, toe.curl, grip * 0.55))
    const axes = turnedBy(sole, bent as [Vec3, Vec3, Vec3])
    const onToe = (at: Vec3) => add(root, into(axes, take(at, toe.root)), paw)
    const knuckle = onToe(toe.knuckle)
    const clawGrown = mix(0.16, 1, claws)
    const nail = paw * clawGrown
    this.writeBone(3 + i, root, axes, paw, paw)
    this.writeBone(3 + TOES + i, knuckle, axes, nail, mix(nail, paw, 0.35))
    const tip = onToe(blend(toe.knuckle, toe.tip, clawGrown))
    return { root, knuckle, tip }
  }

  private writeBone(
    index: number,
    at: Vec3,
    axes: Axes,
    along: number,
    wide: number
  ) {
    const rest = this.rest.bones[index] as Bone
    const stretched: Axes = [
      scaled(axes[0], along),
      scaled(axes[1], wide),
      scaled(axes[2], wide),
    ]
    const toPage = (spot: Vec3) => into(stretched, from(rest.axes, spot))
    const mirror = plainAxes(-this.plan.flank)
    const turn = mirror.flatMap((axis) => [...toPage(axis), 0])
    const place = take(at, toPage(rest.at))
    this.shape.bones.set([...turn, ...place, 1], index * 16)
  }
}

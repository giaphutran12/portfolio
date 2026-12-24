import type { Frame } from '@/components/effects/koi/shared/frame'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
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
  boneAxes,
  plainAxes,
  type RestLeg,
  restLeg,
  scaled,
  TOES,
} from './leg-skeleton'

const DEGREE = Math.PI / 180

/**
 * What a joint may do, in degrees. A knee or elbow only ever closes one way,
 * is never quite straight and never folds flat. Every stance goes through
 * these limits, whatever asked for it.
 */
export const LIMITS = { knee: [12, 142] } as const

/** A place on the body a leg grows from. */
export interface Hold extends Frame {
  /** Half the width of the body here. */
  half: number
}

/** How a leg is held, seen from the body it grows on. */
export interface Stance {
  /** Way of the upper leg. */
  thigh: Vec3
  /** The hinge of the knee, at a right angle to the thigh. */
  hinge: Vec3
  /** Degrees. */
  knee: number
  /** The foot, as three axes seen from the lower leg. */
  foot: Axes
}

/** What is asked of a leg beside its stance. */
export interface Held {
  /** 0 folded away in the fin, 1 grown. */
  grown: number
  claws: number
  /** How far the toes close, 0 to 1. */
  grip: number
  /** Size of the body here against the drawing. */
  scale: number
  /** 0 as in the drawing, 1 as in flight. */
  loose: number
}

/** All the places of one leg in one frame, for drawing and for tests. */
export interface LegShape {
  /** Which of the four it is. */
  leg: number
  hip: Vec3
  knee: Vec3
  ankle: Vec3
  palm: Vec3
  hinge: Vec3
  toes: { root: Vec3; knuckle: Vec3; tip: Vec3 }[]
  grown: number
  /** One turn, size and place for every bone, ready for the shader. */
  bones: Float32Array
}

/** Pixels of the drawing for one of the leg mesh, at a thickness of 1. */
export const MESH = 232
/** Feet are drawn larger than they were modelled. */
export const FOOT = 1.26

const turnedBy = (axes: Axes, by: Axes): Axes => [
  into(axes, by[0]),
  into(axes, by[1]),
  into(axes, by[2]),
]

/** Between two sets of axes, square again afterwards. */
const mixAxes = (a: Axes, b: Axes, share: number): Axes => {
  const x = unit(blend(a[0], b[0], share))
  const y = across(blend(a[1], b[1], share), x)
  return [x, y, cross(x, y)]
}

/** The axes of the body where a leg sits: to the tail, to the back, outward. */
export const seatOf = ({ ahead, up, side }: Hold, flank: number): Axes => [
  scaled(ahead, -1),
  [...up],
  scaled(side, flank),
]

const angleAround = (a: Vec3, b: Vec3, axis: Vec3) =>
  Math.atan2(dot(cross(a, b), axis), dot(a, b)) / DEGREE

export const limited = (stance: Stance): Stance => ({
  ...stance,
  knee: clamp(stance.knee, ...LIMITS.knee),
})

/** Between two stances. The way out goes through the open side. */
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

/**
 * Turns a leg a little flatter to the eye, the way the drawing shows every
 * leg. Never all the way: the knee has to be able to pass through the depth
 * when the body rolls, or it would snap from one side to the other.
 */
export function flattened(stance: Stance, seat: Axes, by: number): Stance {
  if (by <= 0) return stance
  const thigh = into(seat, stance.thigh)
  const hinge = into(seat, stance.hinge)
  const flat = unit([thigh[0], thigh[1], thigh[2] * (1 - by * 0.5)])
  const turned = across([hinge[0], hinge[1], hinge[2] * (1 + by * 0.8)], flat)
  return { ...stance, thigh: from(seat, flat), hinge: from(seat, turned) }
}

/** The hip in flight: low on the flank, in half widths of the body. */
const AIR_SEAT: Vec3 = [0, -0.3, 0.42]

/** Every leg is of one size in flight, in half widths of the body. */
const AIR_THICK = 1.75
const AIR_LONG = 3.2

/** Where a bone is and how it is turned. */
interface Bone {
  at: Vec3
  axes: Axes
}

/** How long and how thick a bone is, against the mesh. */
interface BoneSize {
  along: number
  across: number
}

const PLAIN = plainAxes()

/** One leg: bones of a fixed length on joints with limits. */
export class Leg {
  readonly plan: LegPlan
  /** Half the width of the body where it grows, in the drawing. */
  readonly home: number
  /** The hip in the axes of its seat, in half widths of the body. */
  readonly seat: Vec3
  /** As the drawing shows it. */
  readonly drawn: Stance
  /** Length of upper leg and lower leg, in pixels of the drawing. */
  readonly long: readonly [upper: number, lower: number]
  readonly rest: RestLeg
  readonly shape: LegShape

  constructor(plan: LegPlan, index: number, hold: Hold) {
    this.plan = plan
    this.home = hold.half
    this.rest = restLeg(-plan.flank)
    const { hip, knee, ankle } = plan.drawn
    const [upper, lower] = [take(knee, hip), take(ankle, knee)]
    this.long = [size(upper), size(lower)]
    const seat = seatOf(hold, plan.flank)
    this.seat = scaled(from(seat, take(hip, [...hold.at])), 1 / hold.half)
    const thigh = unit(from(seat, upper))
    const shin = unit(from(seat, lower))
    const hinge = unit(cross(thigh, shin))
    const bend = angleAround(thigh, shin, hinge)
    this.drawn = limited({ thigh, hinge, knee: bend, foot: plan.foot })
    this.shape = {
      leg: index,
      hip,
      knee,
      ankle,
      palm: plan.drawn.palm,
      hinge,
      toes: [],
      grown: 1,
      bones: new Float32Array(16 * BONES),
    }
  }

  /**
   * Puts the leg on the body. It comes out of the fin that was there: first
   * thin and straight between the rays, then it bends, fills out, and last
   * the claws come.
   */
  place(hold: Hold, asked: Stance, held: Held): LegShape {
    const { rest, shape } = this
    const { upper, lower, fat } = this.sizesOf(held)
    const { grown, loose } = held
    const { thigh, hinge, knee, foot } = limited(asked)
    const seat = seatOf(hold, this.plan.flank)
    const bend = mix(LIMITS.knee[0], knee, rise(0.18, 0.9, grown))
    const thighWay = into(seat, thigh)
    const shinWay = into(seat, spin(thigh, hinge, bend * DEGREE))
    shape.hinge = unit(cross(thighWay, shinWay))
    const thighAxes = boneAxes(thighWay, shape.hinge)
    const shinAxes = boneAxes(shinWay, shape.hinge)
    const hipInSeat = blend(this.seat, AIR_SEAT, loose)
    shape.grown = grown
    shape.hip = add([...hold.at], into(seat, hipInSeat), hold.half)
    shape.knee = add(shape.hip, thighAxes[0], upper)
    shape.ankle = add(shape.knee, shinAxes[0], lower)
    this.writeBone(
      0,
      { at: rest.hip, axes: rest.thigh },
      { at: shape.hip, axes: thighAxes },
      { along: upper / size(take(rest.knee, rest.hip)), across: fat }
    )
    this.writeBone(
      1,
      { at: rest.knee, axes: rest.shin },
      { at: shape.knee, axes: shinAxes },
      { along: lower / size(take(rest.ankle, rest.knee)), across: fat }
    )
    this.placeFoot(turnedBy(shinAxes, foot), fat * FOOT, held)
    return shape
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
    this.writeBone(
      2,
      { at: rest.ankle, axes: PLAIN },
      { at: ankle, axes: sole },
      { along: paw, across: paw }
    )
    shape.palm = onFoot(rest.palm)
    shape.toes = rest.toes.map((toe, i) =>
      this.placeToe(i, { at: onFoot(toe.root), axes: sole }, paw, held)
    )
  }

  private placeToe(
    i: number,
    { at: root, axes: sole }: Bone,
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
    this.writeBone(
      3 + i,
      { at: toe.root, axes: PLAIN },
      { at: root, axes },
      { along: paw, across: paw }
    )
    this.writeBone(
      3 + TOES + i,
      { at: toe.knuckle, axes: PLAIN },
      { at: knuckle, axes },
      { along: nail, across: mix(nail, paw, 0.35) }
    )
    const tip = onToe(blend(toe.knuckle, toe.tip, clawGrown))
    return { root, knuckle, tip }
  }

  /**
   * Writes the way from the mesh at rest to the page for one bone, by columns.
   * The mesh is mirrored first for the other side of the body.
   */
  private writeBone(
    index: number,
    rest: Bone,
    { at, axes }: Bone,
    { along, across: wide }: BoneSize
  ) {
    const stretched: Axes = [
      scaled(axes[0], along),
      scaled(axes[1], wide),
      scaled(axes[2], wide),
    ]
    const toPage = (spot: Vec3) => into(stretched, from(rest.axes, spot))
    const [x, y, z] = plainAxes(-this.plan.flank)
    this.shape.bones.set(
      [
        ...toPage(x),
        0,
        ...toPage(y),
        0,
        ...toPage(z),
        0,
        ...take(at, toPage(rest.at)),
        1,
      ],
      index * 16
    )
  }
}

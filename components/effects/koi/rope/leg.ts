import { clamp, mix, rise } from '@/components/effects/koi/numbers'
import type { Hold } from './rope'
import {
  type Axes,
  across,
  add,
  blend,
  cross,
  dot,
  from,
  into,
  spin,
  take,
  unit,
  type Vec3,
} from './vectors'

const DEGREE = Math.PI / 180

/**
 * What a joint may do, in degrees. A knee or elbow only ever closes one way,
 * is never quite straight and never folds flat. The ankle bends back against
 * it. Every pose goes through these limits, whatever asked for it.
 */
export const LIMITS = {
  knee: [14, 142],
  ankle: [-135, 40],
} as const

/** A leg as the drawing shows it, in pixels of the drawing. */
interface Drawn {
  hip: Vec3
  knee: Vec3
  ankle: Vec3
  palm: Vec3
  /** For each toe: where it leaves the foot, its last knuckle, its claw. */
  toes: readonly (readonly [root: Vec3, pad: Vec3, bend: Vec3, tip: Vec3])[]
}

export interface LegPlan {
  name: string
  isHind: boolean
  /** 1 on the flank `Hold.side` points to, -1 on the other one. */
  flank: 1 | -1
  /** Thickness of everything, 1 for the leg nearest to us. */
  thick: number
  /** Length of upper leg, lower leg and foot, in pixels of the drawing. */
  bones: readonly [number, number, number]
  drawn: Drawn
}

/** How a leg is held, seen from the body it grows on. */
export interface Stance {
  /** Way of the upper leg. */
  thigh: Vec3
  /** The hinge of the knee, at a right angle to the thigh. */
  hinge: Vec3
  /** Degrees. */
  knee: number
  ankle: number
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
  toes: { root: Vec3; knuckle: Vec3; pad: Vec3; bend: Vec3; tip: Vec3 }[]
  thick: number
  /** 0 not there, 1 grown. */
  grown: number
  claws: number
  light: number
}

/** The four legs, two pairs. The first of each pair is on the near flank. */
export const LEGS: readonly LegPlan[] = [
  {
    name: 'front left',
    isHind: false,
    flank: -1,
    thick: 1,
    bones: [196, 238, 52],
    drawn: {
      hip: [1212, 1072, 112],
      knee: [1022, 1108, 138],
      ankle: [1186, 1276, 165],
      palm: [1226, 1306, 170],
      toes: [
        [
          [1196, 1302, 172],
          [1134, 1326, 180],
          [1092, 1372, 186],
          [1144, 1420, 190],
        ],
        [
          [1236, 1310, 180],
          [1308, 1346, 200],
          [1336, 1396, 210],
          [1277, 1423, 214],
        ],
        [
          [1240, 1284, 160],
          [1350, 1290, 160],
          [1414, 1330, 160],
          [1376, 1381, 160],
        ],
        [
          [1196, 1300, 150],
          [1146, 1282, 92],
          [1106, 1290, 72],
          [1106, 1330, 62],
        ],
      ],
    },
  },
  {
    name: 'front right',
    isHind: false,
    flank: 1,
    thick: 0.8,
    bones: [150, 186, 40],
    drawn: {
      hip: [1526, 690, -20],
      knee: [1638, 712, -108],
      ankle: [1762, 704, 30],
      palm: [1800, 712, 38],
      toes: [
        [
          [1782, 694, 44],
          [1812, 642, 56],
          [1872, 634, 64],
          [1850, 691, 72],
        ],
        [
          [1812, 696, 40],
          [1890, 676, 40],
          [1930, 684, 40],
          [1916, 735, 40],
        ],
        [
          [1816, 720, 40],
          [1880, 742, 44],
          [1922, 770, 48],
          [1865, 797, 52],
        ],
        [
          [1778, 726, 46],
          [1738, 776, 60],
          [1738, 834, 66],
          [1784, 819, 72],
        ],
      ],
    },
  },
  {
    name: 'hind left',
    isHind: true,
    flank: 1,
    thick: 0.72,
    bones: [112, 128, 150],
    drawn: {
      hip: [1890, 342, -330],
      knee: [2000, 338, -300],
      ankle: [1942, 452, -290],
      palm: [2094, 428, -280],
      toes: [
        [
          [2102, 420, -286],
          [2124, 346, -300],
          [2106, 316, -302],
          [2149, 344, -302],
        ],
        [
          [2106, 416, -282],
          [2174, 327, -282],
          [2198, 296, -282],
          [2221, 327, -282],
        ],
        [
          [2106, 420, -272],
          [2222, 356, -266],
          [2264, 338, -262],
          [2253, 395, -262],
        ],
        [
          [2106, 428, -264],
          [2212, 402, -254],
          [2254, 420, -250],
          [2210, 446, -250],
        ],
      ],
    },
  },
  {
    name: 'hind right',
    isHind: true,
    flank: -1,
    thick: 0.72,
    bones: [112, 146, 118],
    drawn: {
      hip: [2004, 742, -268],
      knee: [2112, 772, -246],
      ankle: [1984, 848, -230],
      palm: [2072, 926, -222],
      toes: [
        [
          [2070, 938, -216],
          [2046, 956, -212],
          [2008, 972, -208],
          [2037, 999, -208],
        ],
        [
          [2080, 936, -214],
          [2150, 984, -200],
          [2164, 1012, -196],
          [2119, 1022, -192],
        ],
        [
          [2084, 930, -222],
          [2180, 936, -222],
          [2222, 956, -222],
          [2188, 994, -222],
        ],
        [
          [2082, 924, -230],
          [2150, 906, -244],
          [2180, 896, -248],
          [2174, 922, -248],
        ],
      ],
    },
  },
]

/** The hip in flight: low on the flank, in half widths of the body. */
const AIR_SEAT: Vec3 = [0, -0.36, 0.6]

interface Foot {
  root: Vec3
  knuckle: Vec3
  pad: Vec3
  bend: Vec3
  tip: Vec3
  /** Around this the toe closes. */
  curl: Vec3
}

/** The axes of the body where a leg sits: to the tail, to the back, outward. */
export const seatOf = (hold: Hold, flank: number): Axes => [
  hold.back,
  hold.up,
  [hold.side[0] * flank, hold.side[1] * flank, hold.side[2] * flank],
]

/** Angle from `a` to `b`, counted around `axis`. */
const angleAround = (a: Vec3, b: Vec3, axis: Vec3) =>
  Math.atan2(dot(cross(a, b), axis), dot(a, b)) / DEGREE

export const limited = (stance: Stance): Stance => ({
  ...stance,
  knee: clamp(stance.knee, ...LIMITS.knee),
  ankle: clamp(stance.ankle, ...LIMITS.ankle),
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
  const turned = blend(a.hinge, b.hinge, share)
  const hinge = across(
    dot(turned, turned) < 0.02 ? add(turned, [0.3, 0.3, 0]) : turned,
    thigh
  )
  return {
    thigh,
    hinge,
    knee: mix(a.knee, b.knee, share),
    ankle: mix(a.ankle, b.ankle, share),
  }
}

/**
 * A hinge at a right angle to the thigh. Where the wished one points along the
 * thigh there is none, so it leans over to the way we look.
 */
export function hingeFor(wish: Vec3, thigh: Vec3, eye: Vec3): Vec3 {
  const left = add(wish, thigh, -dot(wish, thigh))
  const side = dot(wish, eye) < 0 ? -1 : 1
  const spare = across(eye, thigh)
  const need = Math.max(0, 0.4 - Math.hypot(...left))
  return unit(add(left, spare, need * side))
}

/**
 * Turns a leg flat to the eye, the way the drawing shows every leg, so it is
 * seen at its full length and never as a stump that points at us. Where the
 * knee would have to bend toward us, the leg is held nearly straight.
 */
export function flattened(stance: Stance, seat: Axes, by: number): Stance {
  if (by <= 0) return stance
  const thigh = into(seat, stance.thigh)
  const hinge = into(seat, stance.hinge)
  const keep = 1 - by * 0.8
  const flatThigh = unit([thigh[0], thigh[1], thigh[2] * keep])
  const flatHinge = hingeFor(
    [hinge[0] * keep, hinge[1] * keep, hinge[2]],
    flatThigh,
    [0, 0, 1]
  )
  const isFlat = mix(1, rise(0.25, 0.9, Math.abs(flatHinge[2])), by)
  return {
    thigh: from(seat, flatThigh),
    hinge: from(seat, flatHinge),
    knee: mix(18, stance.knee, isFlat),
    ankle: mix(-6, stance.ankle, isFlat),
  }
}

/** What is asked of a leg beside its stance. */
export interface Held {
  grown: number
  claws: number
  /** How far the toes close. */
  grip: number
  /** Size of the body here against the drawing. */
  scale: number
  /** 0 as in the drawing, 1 as in flight. */
  loose: number
}

/** One leg: bones of a fixed length on joints with limits. */
export class Leg {
  readonly plan: LegPlan
  /** Half the width of the body where it grows, in the drawing. */
  readonly home: number
  /** The hip in the axes of its seat, in half widths of the body. */
  seat: Vec3
  /** As the drawing shows it. */
  readonly drawn: Stance
  private feet: Foot[]
  readonly shape: LegShape

  constructor(plan: LegPlan, hold: Hold) {
    this.plan = plan
    this.home = hold.half
    const seat = seatOf(hold, plan.flank)
    const { hip, knee, ankle, palm, toes } = plan.drawn
    const hipIn = from(seat, take(hip, hold.at))
    this.seat = [
      hipIn[0] / hold.half,
      hipIn[1] / hold.half,
      hipIn[2] / hold.half,
    ]
    const thigh = unit(from(seat, take(knee, hip)))
    const shin = unit(from(seat, take(ankle, knee)))
    const foot = unit(from(seat, take(palm, ankle)))
    const hinge = unit(cross(thigh, shin))
    this.drawn = limited({
      thigh,
      hinge,
      knee: angleAround(thigh, shin, hinge),
      ankle: angleAround(shin, foot, hinge),
    })
    const way = spin(
      spin(thigh, hinge, this.drawn.knee * DEGREE),
      hinge,
      this.drawn.ankle * DEGREE
    )
    const axes: Axes = [way, hinge, cross(way, hinge)]
    const local = (spot: Vec3): Vec3 => from(axes, from(seat, take(spot, palm)))
    this.feet = toes.map((toe) => {
      const [root, pad, bend, tip] = toe.map(local) as [Vec3, Vec3, Vec3, Vec3]
      const along = unit(take(pad, root))
      const curl = unit(cross(along, take(tip, pad)))
      const long = Math.hypot(...take(pad, root))
      const knuckle = add(blend(root, pad, 0.5), cross(along, curl), long * 0.1)
      return { root, knuckle, pad, bend, tip, curl }
    })
    const spot = (): Vec3 => [0, 0, 0]
    this.shape = {
      leg: LEGS.indexOf(plan),
      hip: spot(),
      knee: spot(),
      ankle: spot(),
      palm: spot(),
      hinge: [0, 0, 1],
      toes: this.feet.map(() => ({
        root: spot(),
        knuckle: spot(),
        pad: spot(),
        bend: spot(),
        tip: spot(),
      })),
      thick: plan.thick,
      grown: 1,
      claws: 1,
      light: 1,
    }
  }

  /**
   * Puts the leg on the body. It grows out of its hip: every part is there
   * from the start, only small, and the far parts follow a little later.
   */
  place(
    hold: Hold,
    asked: Stance,
    { grown = 1, claws = 1, grip = 0, scale = 1, loose = 0 }: Partial<Held> = {}
  ): LegShape {
    const { plan, seat, shape, feet } = this
    const { thigh, hinge, knee, ankle } = limited(asked)
    const axes = seatOf(hold, plan.flank)
    const world = (a: Vec3) => into(axes, a)
    const first = scale * rise(0, 0.8, grown)
    const second = scale * rise(0.04, 0.9, grown)
    const third = scale * rise(0.08, 1, grown)
    const shin = spin(thigh, hinge, knee * DEGREE)
    const way = spin(shin, hinge, ankle * DEGREE)
    const [upper, lower, last] = plan.bones
    shape.hip = add(hold.at, world(blend(seat, AIR_SEAT, loose)), hold.half)
    shape.knee = add(shape.hip, world(thigh), upper * first)
    shape.ankle = add(shape.knee, world(shin), lower * second)
    shape.palm = add(shape.ankle, world(way), last * third)
    shape.hinge = world(hinge)
    const sole: Axes = [world(way), world(hinge), world(cross(way, hinge))]
    for (const [i, foot] of feet.entries()) {
      const toe = shape.toes[i]
      if (!toe) continue
      const close = (spot: Vec3, about: Vec3, by: number) =>
        add(about, spin(take(spot, about), foot.curl, by * DEGREE))
      const put = (spot: Vec3) => add(shape.palm, into(sole, spot), third)
      const bent = (spot: Vec3) =>
        close(close(spot, foot.pad, grip * 16), foot.root, grip * 14)
      toe.root = put(foot.root)
      toe.knuckle = put(bent(foot.knuckle))
      toe.pad = put(bent(foot.pad))
      toe.bend = put(bent(blend(foot.pad, foot.bend, mix(0.3, 1, claws))))
      toe.tip = put(bent(blend(foot.pad, foot.tip, mix(0.3, 1, claws))))
    }
    shape.thick = plan.thick * third
    shape.grown = grown
    shape.claws = claws
    shape.light = hold.light
    return shape
  }
}

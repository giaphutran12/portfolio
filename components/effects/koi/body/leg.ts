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
import { BONES, REST, REST_TOES, TOES } from './leg-skeleton'

const DEGREE = Math.PI / 180

/**
 * What a joint may do, in degrees. A knee or elbow only ever closes one way,
 * is never quite straight and never folds flat. Every stance goes through
 * these limits, whatever asked for it.
 */
export const LIMITS = { knee: [12, 142] } as const

/** A place on the body a leg grows from. */
export interface Hold {
  at: Vec3
  /** Along the body, toward the tail. */
  back: Vec3
  /** Out of the spine, away from the belly. */
  up: Vec3
  /** Toward one flank. The other flank is the opposite way. */
  side: Vec3
  /** Half the width of the body here. */
  half: number
}

/** A leg as the drawing shows it, in pixels of the drawing. */
export interface Drawn {
  hip: Vec3
  knee: Vec3
  ankle: Vec3
  palm: Vec3
  /** For each toe one can see: its last knuckle, and the tip of its claw. */
  toes: readonly (readonly [knuckle: Vec3, tip: Vec3])[]
}

export interface LegPlan {
  name: string
  isHind: boolean
  /** 1 on the flank `Hold.side` points to, -1 on the other one. */
  flank: 1 | -1
  /** Thickness of everything, 1 for the leg nearest to us. */
  thick: number
  drawn: Drawn
  /**
   * The foot in that drawing, seen from the lower leg. Found by
   * `bun lib/scripts/beast/feet.ts`, which lays the mesh over the drawing.
   */
  foot: Axes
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

/** The four legs, two pairs, as they are held in the finished pose. */
export const LEGS: readonly LegPlan[] = [
  {
    name: 'front, near side',
    isHind: false,
    flank: -1,
    thick: 1,
    foot: [
      [0.8751, -0.2651, -0.4049],
      [-0.4818, -0.5565, -0.6769],
      [-0.0459, 0.7874, -0.6147],
    ],
    drawn: {
      hip: [1165, 1082, 84],
      knee: [1002, 1188, 120],
      ankle: [1165, 1312, 150],
      palm: [1192, 1336, 156],
      toes: [
        [
          [1075, 1370, 170],
          [1087, 1460, 176],
        ],
        [
          [1275, 1390, 190],
          [1260, 1475, 196],
        ],
        [
          [1350, 1312, 160],
          [1372, 1425, 160],
        ],
      ],
    },
  },
  {
    name: 'front, far side',
    isHind: false,
    flank: 1,
    thick: 0.64,
    foot: [
      [0.8939, 0.4309, 0.1237],
      [-0.4397, 0.7886, 0.4299],
      [0.0877, -0.4387, 0.8944],
    ],
    drawn: {
      hip: [1540, 700, -60],
      knee: [1654, 736, -90],
      ankle: [1766, 754, -40],
      palm: [1796, 750, -34],
      toes: [
        [
          [1820, 670, -30],
          [1862, 697, -30],
        ],
        [
          [1890, 720, -30],
          [1930, 773, -30],
        ],
        [
          [1895, 780, -30],
          [1883, 840, -30],
        ],
        [
          [1745, 820, -30],
          [1785, 858, -30],
        ],
      ],
    },
  },
  {
    name: 'hind, far side',
    isHind: true,
    flank: 1,
    thick: 0.56,
    foot: [
      [0.6582, -0.7124, -0.2433],
      [-0.7319, -0.6812, 0.0145],
      [-0.1761, 0.1685, -0.9699],
    ],
    drawn: {
      hip: [1938, 364, -345],
      knee: [1922, 478, -300],
      ankle: [2118, 470, -290],
      palm: [2164, 430, -284],
      toes: [
        [
          [2140, 370, -280],
          [2172, 345, -280],
        ],
        [
          [2195, 360, -280],
          [2262, 350, -280],
        ],
        [
          [2255, 385, -280],
          [2307, 435, -280],
        ],
        [
          [2245, 425, -280],
          [2262, 493, -280],
        ],
      ],
    },
  },
  {
    name: 'hind, near side',
    isHind: true,
    flank: -1,
    thick: 0.58,
    foot: [
      [0.8585, -0.0704, -0.508],
      [-0.349, -0.8059, -0.4782],
      [-0.3758, 0.5878, -0.7164],
    ],
    drawn: {
      hip: [2058, 796, -300],
      knee: [1984, 906, -266],
      ankle: [2086, 984, -250],
      palm: [2106, 1002, -246],
      toes: [
        [
          [2035, 1015, -240],
          [2053, 1071, -240],
        ],
        [
          [2165, 1040, -240],
          [2160, 1095, -240],
        ],
        [
          [2210, 995, -240],
          [2225, 1060, -240],
        ],
        [
          [2165, 960, -240],
          [2208, 970, -240],
        ],
      ],
    },
  },
]

/** Pixels of the drawing for one of the leg mesh, at a thickness of 1. */
export const MESH = 232
/** Feet are drawn larger than they were modelled. */
export const FOOT = 1.26

const mirrored = ([x, y, z]: Vec3, by: number): Vec3 => [x, y, z * by]

/** The axes of a bone: along it, its hinge, and across both. */
export const boneAxes = (way: Vec3, hinge: Vec3): Axes => {
  const along = unit(way)
  const side = across(hinge, along)
  return [along, side, cross(along, side)]
}

const turnedBy = (axes: Axes, by: Axes): Axes => [
  into(axes, by[0]),
  into(axes, by[1]),
  into(axes, by[2]),
]

/** The same three axes, seen from another three. */
export const seenFrom = (axes: Axes, of: Axes): Axes => [
  from(axes, of[0]),
  from(axes, of[1]),
  from(axes, of[2]),
]

/** Between two sets of axes, square again afterwards. */
const mixAxes = (a: Axes, b: Axes, share: number): Axes => {
  const x = unit(blend(a[0], b[0], share))
  const y = across(blend(a[1], b[1], share), x)
  return [x, y, cross(x, y)]
}

export interface RestLeg {
  hip: Vec3
  knee: Vec3
  ankle: Vec3
  palm: Vec3
  toes: { root: Vec3; knuckle: Vec3; tip: Vec3; curl: Vec3 }[]
  thigh: Axes
  shin: Axes
  /** The foot as modelled, seen from the lower leg. */
  foot: Axes
}

/** The mesh at rest, for either side of the body. */
export function restLeg(flip: number): RestLeg {
  const hip = mirrored(REST.hip, flip)
  const knee = mirrored(REST.knee, flip)
  const ankle = mirrored(REST.ankle, flip)
  const palm = mirrored(REST.palm, flip)
  const hinge = unit(cross(take(knee, hip), take(ankle, knee)))
  const shin = boneAxes(take(ankle, knee), hinge)
  const whole: Axes = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, flip],
  ]
  return {
    hip,
    knee,
    ankle,
    palm,
    thigh: boneAxes(take(knee, hip), hinge),
    shin,
    foot: seenFrom(shin, whole),
    toes: REST_TOES.map((toe) => {
      const [root, knuckle, tip] = toe.map((at) => mirrored(at, flip)) as [
        Vec3,
        Vec3,
        Vec3,
      ]
      const curl = unit(cross(take(knuckle, root), take(tip, knuckle)))
      return { root, knuckle, tip, curl }
    }),
  }
}

/** The axes of the body where a leg sits: to the tail, to the back, outward. */
export const seatOf = (hold: Hold, flank: number): Axes => [
  hold.back,
  hold.up,
  [hold.side[0] * flank, hold.side[1] * flank, hold.side[2] * flank],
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
    hinge: hingeFor(blend(a.hinge, b.hinge, share), thigh),
    knee: mix(a.knee, b.knee, share),
    foot: mixAxes(a.foot, b.foot, share),
  }
}

/** A hinge at a right angle to the thigh, as near to the wished one as it can. */
export const hingeFor = (wish: Vec3, thigh: Vec3): Vec3 => across(wish, thigh)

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

/** One leg: bones of a fixed length on joints with limits. */
export class Leg {
  readonly plan: LegPlan
  /** Half the width of the body where it grows, in the drawing. */
  readonly home: number
  /** The hip in the axes of its seat, in half widths of the body. */
  seat: Vec3
  /** As the drawing shows it. */
  readonly drawn: Stance
  /** The foot as it was modelled, for flight. */
  readonly ease: Axes
  /** Length of upper leg, lower leg and foot, in pixels of the drawing. */
  readonly long: readonly [number, number, number]
  readonly rest: RestLeg
  readonly shape: LegShape

  constructor(plan: LegPlan, index: number, hold: Hold) {
    this.plan = plan
    this.home = hold.half
    const seat = seatOf(hold, plan.flank)
    const { hip, knee, ankle } = plan.drawn
    const hipIn = from(seat, take(hip, hold.at))
    this.seat = [
      hipIn[0] / hold.half,
      hipIn[1] / hold.half,
      hipIn[2] / hold.half,
    ]
    const rest = restLeg(-plan.flank)
    this.rest = rest
    this.ease = rest.foot
    const upper = take(knee, hip)
    const lower = take(ankle, knee)
    const wide = MESH * plan.thick
    const thighIn = unit(from(seat, upper))
    const shinIn = unit(from(seat, lower))
    const hingeIn = unit(cross(thighIn, shinIn))
    this.drawn = limited({
      thigh: thighIn,
      hinge: hingeIn,
      knee: angleAround(thighIn, shinIn, hingeIn),
      foot: plan.foot,
    })
    this.long = [
      size(upper),
      size(lower),
      size(take(rest.palm, rest.ankle)) * wide * FOOT,
    ]
    const spot = (): Vec3 => [0, 0, 0]
    this.shape = {
      leg: index,
      hip: spot(),
      knee: spot(),
      ankle: spot(),
      palm: spot(),
      hinge: [0, 0, 1],
      toes: rest.toes.map(() => ({
        root: spot(),
        knuckle: spot(),
        tip: spot(),
      })),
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
    const { plan, shape, rest, long } = this
    const { grown, claws, grip, scale, loose } = held
    const { thigh, hinge, knee, foot } = limited(asked)
    const axes = seatOf(hold, plan.flank)
    const world = (a: Vec3) => into(axes, a)
    const airy = mix(1, AIR_THICK / ((plan.thick * MESH) / this.home), loose)
    const longer = mix(1, AIR_LONG / ((long[0] + long[1]) / this.home), loose)
    const fat = plan.thick * MESH * scale * airy * mix(0.12, 1, grown)
    const paw = fat * FOOT
    const reach = scale * longer * mix(0.12, 1, grown)
    const bend = mix(LIMITS.knee[0], knee, rise(0.18, 0.9, grown))
    const shin = spin(thigh, hinge, bend * DEGREE)
    const thighWay = world(thigh)
    const shinWay = world(shin)
    const pole = unit(cross(thighWay, shinWay))
    const thighAxes = boneAxes(thighWay, pole)
    const shinAxes = boneAxes(shinWay, pole)
    const footAxes = turnedBy(shinAxes, foot)
    const [upper, lower] = long
    shape.hip = add(
      hold.at,
      world(blend(this.seat, AIR_SEAT, loose)),
      hold.half
    )
    shape.knee = add(shape.hip, thighAxes[0], upper * reach)
    shape.ankle = add(shape.knee, shinAxes[0], lower * reach)
    shape.hinge = pole
    shape.grown = grown

    const { bones } = shape
    const flip = -plan.flank
    writeBone(bones, 0, rest.hip, rest.thigh, shape.hip, thighAxes, flip, {
      along: (upper * reach) / size(take(rest.knee, rest.hip)),
      across: fat,
    })
    writeBone(bones, 1, rest.knee, rest.shin, shape.knee, shinAxes, flip, {
      along: (lower * reach) / size(take(rest.ankle, rest.knee)),
      across: fat,
    })
    const plain: Axes = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]
    const sole = turnedBy(footAxes, [plain[0], plain[1], [0, 0, flip]])
    writeBone(bones, 2, rest.ankle, plain, shape.ankle, sole, flip, {
      along: paw,
      across: paw,
    })
    const onFoot = (at: Vec3) =>
      add(shape.ankle, into(sole, take(at, rest.ankle)), paw)
    shape.palm = onFoot(rest.palm)
    for (const [i, toe] of rest.toes.entries()) {
      const out = shape.toes[i]
      if (!out) continue
      const turn = grip * 0.55
      const bent = plain.map((axis) => spin(axis, toe.curl, turn)) as [
        Vec3,
        Vec3,
        Vec3,
      ]
      const toeAxes = turnedBy(sole, bent)
      out.root = onFoot(toe.root)
      const onToe = (at: Vec3) =>
        add(out.root, into(toeAxes, take(at, toe.root)), paw)
      out.knuckle = onToe(toe.knuckle)
      out.tip = onToe(blend(toe.knuckle, toe.tip, mix(0.16, 1, claws)))
      writeBone(bones, 3 + i, toe.root, plain, out.root, toeAxes, flip, {
        along: paw,
        across: paw,
      })
      const nail = paw * mix(0.16, 1, claws)
      const claw = 3 + TOES + i
      writeBone(bones, claw, toe.knuckle, plain, out.knuckle, toeAxes, flip, {
        along: nail,
        across: mix(nail, paw, 0.35),
      })
    }
    return shape
  }
}

/**
 * Writes the way from the mesh at rest to the page for one bone, by columns.
 * `flip` mirrors the mesh for the other side of the body first.
 */
function writeBone(
  into_: Float32Array,
  index: number,
  origin: Vec3,
  rest: Axes,
  place: Vec3,
  axes: Axes,
  flip: number,
  { along, across: wide }: { along: number; across: number }
) {
  const at = index * 16
  const sizes = [along, wide, wide] as const
  for (let column = 0; column < 3; column++) {
    for (let row = 0; row < 3; row++) {
      let sum = 0
      for (let k = 0; k < 3; k++) {
        sum +=
          (axes[k]?.[row] ?? 0) * (sizes[k] ?? 1) * (rest[k]?.[column] ?? 0)
      }
      into_[at + column * 4 + row] = sum * (column === 2 ? flip : 1)
    }
    into_[at + column * 4 + 3] = 0
  }
  for (let row = 0; row < 3; row++) {
    into_[at + 12 + row] =
      (place[row] ?? 0) -
      ((into_[at + row] ?? 0) * origin[0] +
        (into_[at + 4 + row] ?? 0) * origin[1] +
        (into_[at + 8 + row] ?? 0) * flip * origin[2])
  }
  into_[at + 15] = 1
}

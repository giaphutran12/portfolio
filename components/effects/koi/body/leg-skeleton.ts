import {
  type Axes,
  across,
  cross,
  from,
  take,
  unit,
  type Vec,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'

/**
 * The bones of the leg mesh as it was modelled, in the mesh's own size. The
 * bake ties every corner to them, the page moves them.
 */
export const REST = {
  hip: [-0.6, 0.76, 0.56],
  knee: [-0.42, -0.12, -0.2],
  ankle: [0.1, -0.5, -0.27],
  palm: [0.28, -0.66, -0.27],
} as const satisfies Record<string, Vec3>

/** For each toe: where it leaves the foot, its last knuckle, its claw. */
export const REST_TOES: readonly (readonly [
  root: Vec3,
  knuckle: Vec3,
  tip: Vec3,
])[] = [
  [
    [0.3, -0.66, -0.12],
    [0.62, -0.66, 0.24],
    [0.77, -0.93, 0.33],
  ],
  [
    [0.42, -0.67, -0.24],
    [0.82, -0.66, -0.22],
    [0.95, -0.95, -0.17],
  ],
  [
    [0.34, -0.67, -0.4],
    [0.66, -0.66, -0.61],
    [0.79, -0.93, -0.73],
  ],
  [
    [0.04, -0.68, -0.38],
    [-0.12, -0.62, -0.76],
    [0, -0.74, -0.91],
  ],
]

export const TOES = REST_TOES.length
/** Thigh, shin, foot, then every toe, then every claw. */
export const BONES = 3 + TOES * 2

export const scaled = ([x, y, z]: Vec, by: number): Vec3 => [
  x * by,
  y * by,
  z * by,
]

/** The axes of the page, or of a mesh mirrored in depth. */
export const plainAxes = (flip = 1): Axes => [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, flip],
]

/** The axes of a bone: along it, its hinge, and across both. */
export const boneAxes = (way: Vec3, hinge: Vec3): Axes => {
  const along = unit(way)
  const side = across(hinge, along)
  return [along, side, cross(along, side)]
}

/** The same three axes, seen from another three. */
export const seenFrom = (axes: Axes, of: Axes): Axes => [
  from(axes, of[0]),
  from(axes, of[1]),
  from(axes, of[2]),
]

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
  const mirrored = ([x, y, z]: Vec3): Vec3 => [x, y, z * flip]
  const [hip, knee, ankle, palm] = [
    mirrored(REST.hip),
    mirrored(REST.knee),
    mirrored(REST.ankle),
    mirrored(REST.palm),
  ]
  const hinge = unit(cross(take(knee, hip), take(ankle, knee)))
  const shin = boneAxes(take(ankle, knee), hinge)
  const toes = REST_TOES.map((toe) => {
    const root = mirrored(toe[0])
    const knuckle = mirrored(toe[1])
    const tip = mirrored(toe[2])
    const curl = unit(cross(take(knuckle, root), take(tip, knuckle)))
    return { root, knuckle, tip, curl }
  })
  return {
    hip,
    knee,
    ankle,
    palm,
    toes,
    thigh: boneAxes(take(knee, hip), hinge),
    shin,
    foot: seenFrom(shin, plainAxes(flip)),
  }
}

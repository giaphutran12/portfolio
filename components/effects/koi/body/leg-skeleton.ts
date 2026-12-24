import {
  type Axes,
  across,
  cross,
  from,
  size,
  take,
  unit,
  type Vec,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'

export const REST = {
  hip: [-0.6, 0.76, 0.56],
  knee: [-0.42, -0.12, -0.2],
  ankle: [0.1, -0.5, -0.27],
  palm: [0.28, -0.66, -0.27],
} as const satisfies Record<string, Vec3>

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
export const BONES = 3 + TOES * 2

export const scaled = ([x, y, z]: Vec, by: number): Vec3 => [
  x * by,
  y * by,
  z * by,
]

export const plainAxes = (flip = 1): Axes => [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, flip],
]

export const boneAxes = (way: Vec3, hinge: Vec3): Axes => {
  const along = unit(way)
  const side = across(hinge, along)
  return [along, side, cross(along, side)]
}

export const seenFrom = (axes: Axes, of: Axes): Axes => [
  from(axes, of[0]),
  from(axes, of[1]),
  from(axes, of[2]),
]

export interface Bone {
  at: Vec3
  axes: Axes
}

export interface RestLeg {
  hip: Vec3
  knee: Vec3
  ankle: Vec3
  palm: Vec3
  toes: { root: Vec3; knuckle: Vec3; tip: Vec3; curl: Vec3 }[]
  long: readonly [upper: number, lower: number]
  bones: readonly Bone[]
  foot: Axes
}

const unturned = (at: Vec3): Bone => ({ at, axes: plainAxes() })

const restJoints = (mirrored: (spot: Vec3) => Vec3) => ({
  hip: mirrored(REST.hip),
  knee: mirrored(REST.knee),
  ankle: mirrored(REST.ankle),
  palm: mirrored(REST.palm),
})

const restToes = (mirrored: (spot: Vec3) => Vec3): RestLeg['toes'] =>
  REST_TOES.map((toe) => {
    const [root, knuckle, tip] = toe.map(mirrored) as [Vec3, Vec3, Vec3]
    const curl = unit(cross(take(knuckle, root), take(tip, knuckle)))
    return { root, knuckle, tip, curl }
  })

export function restLeg(flip: number): RestLeg {
  const mirrored = ([x, y, z]: Vec3): Vec3 => [x, y, z * flip]
  const joints = restJoints(mirrored)
  const { hip, knee, ankle } = joints
  const [upper, lower] = [take(knee, hip), take(ankle, knee)]
  const hinge = unit(cross(upper, lower))
  const shin = boneAxes(lower, hinge)
  const toes = restToes(mirrored)
  return {
    ...joints,
    toes,
    long: [size(upper), size(lower)],
    bones: [
      { at: hip, axes: boneAxes(upper, hinge) },
      { at: knee, axes: shin },
      unturned(ankle),
      ...toes.map(({ root }) => unturned(root)),
      ...toes.map(({ knuckle }) => unturned(knuckle)),
    ],
    foot: seenFrom(shin, plainAxes(flip)),
  }
}

import type { Vec3 } from '@/components/effects/koi/shared/vectors'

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

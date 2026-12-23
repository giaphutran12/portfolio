import { clamp, mix } from './numbers'

/**
 * The shape of the fall, drawn by hand in shares of its box: `u` runs across
 * from 0 to 1, `v` down from the lip (0) to the foot (1).
 */
type Bend = readonly [v: number, u: number, half: number]

export interface Tongue {
  /** 0 far away, 1 right in front. */
  near: number
  path: readonly Bend[]
  /** How wet the brush is: 1 solid white, 0.4 mostly bare. */
  load: number
}

export const TONGUES: readonly Tongue[] = [
  {
    near: 0.1,
    load: 0.6,
    path: [
      [0.05, 0.16, 0.012],
      [0.22, 0.156, 0.014],
      [0.5, 0.16, 0.018],
      [0.7, 0.155, 0.022],
    ],
  },
  {
    near: 0.16,
    load: 0.62,
    path: [
      [-0.02, 0.655, 0.012],
      [0.12, 0.66, 0.016],
      [0.34, 0.655, 0.019],
      [0.5, 0.66, 0.02],
    ],
  },
  {
    near: 0.08,
    load: 0.55,
    path: [
      [0.12, 0.945, 0.01],
      [0.3, 0.95, 0.012],
      [0.62, 0.945, 0.018],
    ],
  },
  {
    near: 0.46,
    load: 0.72,
    path: [
      [-0.035, 0.775, 0.02],
      [0.0, 0.785, 0.03],
      [0.05, 0.795, 0.034],
      [0.3, 0.8, 0.036],
      [0.535, 0.802, 0.042],
    ],
  },
  {
    near: 0.52,
    load: 0.7,
    path: [
      [0.525, 0.775, 0.04],
      [0.57, 0.745, 0.05],
      [0.72, 0.735, 0.056],
      [1.0, 0.725, 0.085],
    ],
  },
  {
    near: 0.5,
    load: 0.6,
    path: [
      [0.53, 0.835, 0.016],
      [0.6, 0.862, 0.022],
      [0.8, 0.87, 0.026],
      [1.0, 0.872, 0.036],
    ],
  },
  {
    near: 0.92,
    load: 0.86,
    path: [
      [-0.06, 0.455, 0.032],
      [-0.012, 0.47, 0.05],
      [0.035, 0.482, 0.062],
      [0.2, 0.487, 0.07],
      [0.33, 0.482, 0.078],
      [0.425, 0.468, 0.088],
    ],
  },
  {
    near: 0.86,
    load: 0.72,
    path: [
      [0.405, 0.415, 0.034],
      [0.45, 0.345, 0.044],
      [0.55, 0.305, 0.054],
      [0.75, 0.288, 0.064],
      [1.05, 0.268, 0.1],
    ],
  },
  {
    near: 1,
    load: 0.94,
    path: [
      [0.3, 0.522, 0.044],
      [0.42, 0.55, 0.076],
      [0.52, 0.572, 0.09],
      [0.7, 0.585, 0.102],
      [0.86, 0.59, 0.12],
      [1.06, 0.592, 0.165],
    ],
  },
]

/** Where water strikes stone: place, strength, and how far it is thrown. */
export const BREAKS: readonly {
  u: number
  v: number
  wide: number
  strong: number
  near: number
}[] = [
  { u: 0.44, v: 0.422, wide: 0.075, strong: 0.8, near: 1 },
  { u: 0.545, v: 0.312, wide: 0.05, strong: 0.32, near: 1 },
  { u: 0.795, v: 0.535, wide: 0.05, strong: 0.5, near: 0.6 },
  { u: 0.585, v: 0.99, wide: 0.19, strong: 2.3, near: 1 },
  { u: 0.27, v: 0.99, wide: 0.12, strong: 1.4, near: 0.95 },
  { u: 0.76, v: 0.985, wide: 0.12, strong: 0.9, near: 0.75 },
  { u: 0.158, v: 0.705, wide: 0.02, strong: 0.22, near: 0.25 },
]

/** The way up for a fish: the great tongue, and then the first one. */
const CLIMB: readonly (readonly [v: number, u: number])[] = [
  [-0.3, 0.45],
  [-0.05, 0.46],
  [0.04, 0.482],
  [0.2, 0.487],
  [0.34, 0.503],
  [0.44, 0.555],
  [0.6, 0.578],
  [1, 0.592],
  [1.3, 0.592],
]

export function climbAt(v: number): number {
  let from = CLIMB[0] ?? [0, 0.5]
  for (const spot of CLIMB) {
    if (spot[0] >= v) {
      const share = clamp((v - from[0]) / (spot[0] - from[0] || 1))
      return mix(from[1], spot[1], share * share * (3 - 2 * share))
    }
    from = spot
  }
  return from[1]
}

import { clamp, mix } from '@/components/effects/koi/numbers'

/**
 * Every change has its own slice of the scroll through the falls, from 0 where
 * the fall fills the screen to 1 where the dragon has flown out of it. Nothing
 * here knows about time, so the reader can stop, go on and go back.
 */
export const SLICES = {
  climb: [0, 0.19],
  leap: [0.19, 0.295],
  lightning: [0.262, 0.302],
  whiskers: [0.29, 0.36],
  skull: [0.315, 0.455],
  size: [0.33, 0.5],
  antlers: [0.35, 0.45],
  skin: [0.36, 0.5],
  fangs: [0.42, 0.485],
  /** The body lengthens round the near coil, and does not cross itself. */
  length: [0.375, 0.565],
  fin: [0.44, 0.62],
  tail: [0.4, 0.54],
  frontRight: [0.485, 0.585],
  frontLeft: [0.51, 0.61],
  frontClaws: [0.56, 0.64],
  /** The rest runs on behind the neck, into the dark and back out. */
  behind: [0.565, 0.725],
  hindLeft: [0.665, 0.765],
  hindRight: [0.69, 0.785],
  hindClaws: [0.735, 0.805],
  mane: [0.735, 0.83],
  eyes: [0.78, 0.845],
  /** It lies as in the drawing from the end of `eyes` to here. */
  flight: [0.885, 1],
} as const satisfies Record<string, readonly [number, number]>

export type Slice = keyof typeof SLICES

/** The pose of the drawing is complete in the middle of this. */
export const POSED = [SLICES.eyes[1], SLICES.flight[0]] as const

/** Starts and ends without a jolt. */
export const ease = (share: number) => {
  const t = clamp(share)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export const partOf = (at: number, slice: Slice) => {
  const [start, end] = SLICES[slice]
  return ease((at - start) / (end - start))
}

/** A value at any place between a few marks, smooth through all of them. */
export function through(
  marks: readonly (readonly [at: number, value: number])[],
  at: number
): number {
  const [first] = marks
  const last = marks.at(-1)
  if (!(first && last)) return 0
  if (at <= first[0]) return first[1]
  if (at >= last[0]) return last[1]
  let i = 0
  while (i < marks.length - 2 && (marks[i + 1]?.[0] ?? 0) <= at) i++
  const a = marks[i] ?? first
  const b = marks[i + 1] ?? last
  const slope = (k: number) => {
    const p = marks[k - 1]
    const c = marks[k]
    const n = marks[k + 1]
    if (!(p && c && n)) return 0
    const before = (c[1] - p[1]) / (c[0] - p[0])
    const after = (n[1] - c[1]) / (n[0] - c[0])
    if (before * after <= 0) return 0
    return (2 * before * after) / (before + after)
  }
  const wide = b[0] - a[0]
  const t = (at - a[0]) / wide
  const t2 = t * t
  const t3 = t2 * t
  return (
    (2 * t3 - 3 * t2 + 1) * a[1] +
    (t3 - 2 * t2 + t) * wide * slope(i) +
    (-2 * t3 + 3 * t2) * b[1] +
    (t3 - t2) * wide * slope(i + 1)
  )
}

/**
 * How far up the fall the koi is, 0 at the foot and 1 at the lip. It gains, is
 * thrown back, hangs on, and drives over the edge.
 */
const CLIMB = [
  [0, 0.03],
  [0.03, 0.2],
  [0.062, 0.45],
  [0.078, 0.47],
  [0.102, 0.27],
  [0.122, 0.24],
  [0.15, 0.5],
  [0.176, 0.82],
  [0.19, 1],
] as const

export const climbedAt = (at: number) => through(CLIMB, at)

/** How hard the koi beats its tail. */
const EFFORT = [
  [0, 0.55],
  [0.05, 0.95],
  [0.085, 0.35],
  [0.115, 0.7],
  [0.15, 1.15],
  [0.19, 1.3],
  [0.23, 0.5],
  [0.3, 0.3],
  [0.5, 0.16],
  [0.75, 0.05],
  [0.845, 0],
  [0.885, 0],
  [0.93, 0.1],
  [1, 0.14],
] as const

export const effortAt = (at: number) => through(EFFORT, at)

export interface Shot {
  x: number
  y: number
  /** Against the size at which the whole pose just fits the screen. */
  zoom: number
}

/** Where the camera looks once the koi has left the water. */
const SHOTS: readonly (readonly [
  at: number,
  x: number,
  y: number,
  zoom: number,
])[] = [
  [0.262, 1330, 700, 1.5],
  [0.31, 1010, 600, 1.85],
  [0.375, 960, 600, 1.75],
  [0.47, 900, 690, 1.35],
  [0.56, 900, 770, 1.12],
  [0.68, 1220, 765, 1.0],
  [0.78, 1344, 760, 1],
  [0.885, 1344, 760, 1],
  [1, 1344, 790, 0.94],
]

export function shotAt(at: number): Shot {
  const read = (part: 1 | 2 | 3) =>
    through(
      SHOTS.map((shot) => [shot[0], shot[part]] as const),
      at
    )
  return { x: read(1), y: read(2), zoom: read(3) }
}

/** 0 in front of the fall, 1 when the camera follows the leap. */
export const liftedAt = (at: number) => ease((at - 0.165) / (0.25 - 0.165))

/** It comes closer a little later than it rises. */
export const closerAt = (at: number) => ease((at - 0.19) / (0.29 - 0.19))

/** How hard lightning strikes: up at once, then it dies away. */
export function strikeAt(at: number): number {
  const [start, end] = SLICES.lightning
  const t = (at - start) / (end - start)
  if (t <= 0 || t >= 1) return 0
  return Math.min(1, t * 9) * (1 - t) ** 1.4
}

export const blendShot = (
  a: Shot,
  b: Shot,
  lifted: number,
  closer: number
): Shot => ({
  x: mix(a.x, b.x, lifted),
  y: mix(a.y, b.y, lifted),
  zoom: a.zoom * (b.zoom / a.zoom) ** closer,
})

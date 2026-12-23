import { clamp, mix, rise } from '@/components/effects/koi/numbers'
import type { Growth, LegGrowth } from './growth'
import type { Rail } from './rail'
import { CLIMB, FULL_UNIT } from './rail'

/**
 * Every change has its own slice of the scroll through the falls, 0 to 1. They
 * overlap on purpose: head, body and fins change together, never one alone.
 * Nothing here knows about time, so the reader can stop, go on and go back.
 */
export const SLICES = {
  whiskers: [0.03, 0.27],
  length: [0.05, 0.9],
  girth: [0.1, 0.46],
  coat: [0.08, 0.44],
  ridge: [0.08, 0.36],
  skull: [0.34, 0.47],
  /** From seen from above to seen from the side. */
  side: [0.35, 0.47],
  frontFar: [0.17, 0.41],
  frontNear: [0.19, 0.43],
  frontClaws: [0.22, 0.42],
  antlers: [0.06, 0.54],
  mark: [0.37, 0.45],
  mane: [0.32, 0.52],
  tail: [0.36, 0.66],
  hindFar: [0.19, 0.45],
  hindNear: [0.21, 0.47],
  hindClaws: [0.24, 0.46],
  eyes: [0.8, 0.88],
  jaw: [0.76, 0.88],
  /** The legs take the stance of the finished pose. */
  settle: [0.72, 0.9],
  /** They let go of it again. */
  leave: [0.93, 1],
} as const satisfies Record<string, readonly [number, number]>

export type Slice = keyof typeof SLICES

/** The finished pose stands still between these two. */
export const POSED = [0.9, 0.93] as const
/** The coil begins here, right after the run to the side. */
export const COIL_FROM = 0.47
const CLIMB_ENDS = 0.34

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

/** Size of one unit of the body as it grows, in pixels near the eye. */
const UNIT = [
  [0, 100],
  [0.3, 100],
  [0.5, 118],
  [0.62, 154],
  [0.74, 205],
  [0.84, FULL_UNIT],
] as const

export const unitAt = (at: number) => through(UNIT, at)

export const KOI_LENGTH = 3.7

/** Share of the coil behind the head. Even, and it comes to rest softly. */
const COIL = [
  [0.47, 0.01],
  [0.52, 0.07],
  [0.6, 0.23],
  [0.7, 0.48],
  [0.8, 0.75],
  [0.86, 0.92],
  [0.9, 1],
] as const

/** How far the head has ridden on the rail. */
export function riddenAt(rail: Rail, at: number): number {
  if (at > COIL_FROM && at < POSED[0]) return rail.coilAt(through(COIL, at))
  const { foot, top } = CLIMB
  const neck = rail.distanceAt(rail.neck)
  const marks = [
    [0, rail.climbTo(foot - 60)],
    [0.17, rail.climbTo(mix(foot, top, 0.52))],
    [CLIMB_ENDS, rail.climbTo(top)],
    [COIL_FROM, rail.coilAt(0.01)],
    [POSED[0], neck],
    [POSED[1], neck],
    [0.965, neck + 520],
    [1, neck + 1700],
  ] as const
  return through(marks, at)
}

/** The body before the coil: it only gets a little longer on the climb. */
const EARLY = [
  [SLICES.length[0], KOI_LENGTH],
  [0.2, KOI_LENGTH * 1.75],
  [CLIMB_ENDS, KOI_LENGTH * 2.7],
  [COIL_FROM, KOI_LENGTH * 4.4],
] as const

/**
 * Length of the body behind the head, in units. In the coil the tail goes on
 * slowly to where it will lie, and the body is all there is between the two.
 */
export function lengthAt(rail: Rail, at: number): number {
  if (at <= COIL_FROM) return through(EARLY, at)
  const tip = rail.distanceAt(rail.tip)
  const start =
    riddenAt(rail, COIL_FROM) - through(EARLY, COIL_FROM) * unitAt(COIL_FROM)
  const share = clamp((at - COIL_FROM) / (POSED[0] - COIL_FROM))
  const tail = mix(start, tip, share ** 1.5 * (2.5 - 1.5 * share))
  const head = Math.min(riddenAt(rail, at), rail.distanceAt(rail.neck))
  return (head - tail) / unitAt(at)
}

const leg = (
  at: number,
  grown: Slice,
  claws: 'frontClaws' | 'hindClaws'
): LegGrowth => ({
  grown: partOf(at, grown),
  claws: partOf(at, claws),
  loose: 1 - partOf(at, 'settle') + partOf(at, 'leave'),
})

/** Everything about the animal but its line, at a place in the story. */
export function growthAt(rail: Rail, at: number): Growth {
  return {
    unit: 60,
    length: lengthAt(rail, at),
    girth: partOf(at, 'girth'),
    coat: partOf(at, 'coat'),
    skull: partOf(at, 'skull'),
    antlers: partOf(at, 'antlers'),
    mane: partOf(at, 'mane'),
    whiskers: partOf(at, 'whiskers'),
    fins:
      (1 + 0.45 * rise(0.01, 0.1, at)) *
      (1 - partOf(at, 'frontNear') * 0.5 - partOf(at, 'hindNear') * 0.5),
    tail: (1 + 0.75 * rise(0.02, 0.24, at)) * (1 - partOf(at, 'tail')),
    ridge: partOf(at, 'ridge'),
    mark: 1 - partOf(at, 'mark'),
    eyes: partOf(at, 'eyes'),
    side: partOf(at, 'side'),
    legs: [
      leg(at, 'frontNear', 'frontClaws'),
      leg(at, 'frontFar', 'frontClaws'),
      leg(at, 'hindFar', 'hindClaws'),
      leg(at, 'hindNear', 'hindClaws'),
    ],
  }
}

/** How hard it beats against the water, 0 to 1. */
const EFFORT = [
  [0, 0.75],
  [0.1, 1],
  [0.3, 0.9],
  [0.42, 0.4],
  [0.6, 0.12],
  [0.88, 0],
] as const

export const effortAt = (at: number) => through(EFFORT, at)

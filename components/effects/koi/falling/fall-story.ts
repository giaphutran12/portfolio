import { type Growth, KOI } from '@/components/effects/koi/body/growth'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import { CLIMB, FULL_UNIT } from './fall-drawing'
import type { FallPath } from './fall-path'

export const SLICES = {
  whiskers: [0.03, 0.27],
  length: [0.05, 0.9],
  girth: [0.1, 0.46],
  coat: [0.08, 0.44],
  ridge: [0.08, 0.36],
  skull: [0.33, 0.5],
  side: [0.35, 0.47],
  fins: [0.2, 0.46],
  antlers: [0.06, 0.74],
  mark: [0.37, 0.45],
  mane: [0.32, 0.78],
  tail: [0.36, 0.66],
  eyes: [0.8, 0.88],
  jaw: [0.76, 0.88],
  settle: [0.72, 0.9],
  leave: [0.93, 1],
  longer: [0.02, 0.3],
  fed: [0.3, 0.84],
} as const satisfies Record<string, readonly [number, number]>

export type Slice = keyof typeof SLICES

export const POSED = [0.9, 0.93] as const
const COIL_FROM = 0.47
const CLIMB_ENDS = 0.34

export const ease = (share: number) => {
  const t = clamp(share)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

export const easeBetween = (start: number, end: number, at: number) =>
  ease((at - start) / (end - start))

export const partOf = (at: number, slice: Slice) => {
  const [start, end] = SLICES[slice]
  return easeBetween(start, end, at)
}

type Marks = readonly (readonly [at: number, value: number])[]

function slopeAt(marks: Marks, k: number): number {
  const [last, here, next] = [marks[k - 1], marks[k], marks[k + 1]]
  if (!(last && here && next)) return 0
  const before = (here[1] - last[1]) / (here[0] - last[0])
  const after = (next[1] - here[1]) / (next[0] - here[0])
  return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
}

export function through(marks: Marks, at: number): number {
  const i = marks.findLastIndex(([start]) => start <= at)
  const [from, to] = [marks[i], marks[i + 1]]
  if (!from) return marks[0]?.[1] ?? 0
  if (!to) return from[1]
  const wide = to[0] - from[0]
  const t = (at - from[0]) / wide
  const t2 = t * t
  const t3 = t2 * t
  return (
    (2 * t3 - 3 * t2 + 1) * from[1] +
    (t3 - 2 * t2 + t) * wide * slopeAt(marks, i) +
    (-2 * t3 + 3 * t2) * to[1] +
    (t3 - t2) * wide * slopeAt(marks, i + 1)
  )
}

const UNIT = [
  [0, 100],
  [0.3, 100],
  [0.5, 118],
  [0.62, 154],
  [0.74, 205],
  [0.84, FULL_UNIT],
] as const

export const unitAt = (at: number) => through(UNIT, at)

const COIL = [
  [0.47, 0.01],
  [0.52, 0.07],
  [0.6, 0.23],
  [0.7, 0.48],
  [0.8, 0.75],
  [0.86, 0.92],
  [0.9, 1],
] as const

export function headDistanceAt(rail: FallPath, at: number): number {
  if (at > COIL_FROM && at < POSED[0]) return rail.coilAt(through(COIL, at))
  const { foot, top } = CLIMB
  const neck = rail.neckDistance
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

const EARLY = [
  [SLICES.length[0], KOI.length],
  [0.2, KOI.length * 1.75],
  [CLIMB_ENDS, KOI.length * 2.7],
  [COIL_FROM, KOI.length * 4.4],
] as const

export function lengthAt(rail: FallPath, at: number): number {
  if (at <= COIL_FROM) return through(EARLY, at)
  const tip = rail.tipDistance
  const start =
    headDistanceAt(rail, COIL_FROM) -
    through(EARLY, COIL_FROM) * unitAt(COIL_FROM)
  const share = clamp((at - COIL_FROM) / (POSED[0] - COIL_FROM))
  const tail = mix(start, tip, share ** 1.5 * (2.5 - 1.5 * share))
  const head = Math.min(headDistanceAt(rail, at), rail.neckDistance)
  return (head - tail) / unitAt(at)
}

const LEGS_GROW = [
  [0.18, 0],
  [0.34, 0.28],
  [0.47, 0.54],
  [0.62, 0.82],
  [0.74, 0.93],
  [0.84, 1],
] as const

const HEAD_GROWS = [
  [0.33, 1],
  [0.47, 0.94],
  [0.6, 0.8],
  [0.72, 0.86],
  [0.84, 1],
] as const

const EVEN = [
  [0.4, 0],
  [0.6, 0.48],
  [0.7, 0.37],
  [0.84, 0],
] as const

export const evenAt = (at: number) => through(EVEN, at)

export const koiSizeAt = (size: number, at: number) =>
  size ** (1 - partOf(at, 'longer'))
export const thicknessAt = (size: number, at: number) =>
  size ** (partOf(at, 'longer') - partOf(at, 'fed') + partOf(at, 'leave'))

export function growthAt(rail: FallPath, at: number): Growth {
  const grown = through(LEGS_GROW, at)
  const loose = 1 - partOf(at, 'settle') + partOf(at, 'leave')
  const leg = { grown, claws: grown, loose }
  return {
    unit: KOI.unit,
    length: lengthAt(rail, at),
    girth: partOf(at, 'girth'),
    coat: partOf(at, 'coat'),
    skull: partOf(at, 'skull'),
    head: through(HEAD_GROWS, at),
    antlers: partOf(at, 'antlers'),
    mane: partOf(at, 'mane'),
    whiskers: partOf(at, 'whiskers'),
    fins: (1 + 0.45 * rise(0.01, 0.1, at)) * (1 - partOf(at, 'fins')),
    tail: (1 + 0.75 * rise(0.02, 0.24, at)) * (1 - partOf(at, 'tail')),
    ridge: partOf(at, 'ridge'),
    mark: 1 - partOf(at, 'mark'),
    eyes: partOf(at, 'eyes'),
    side: partOf(at, 'side'),
    legs: [leg, leg, leg, leg],
  }
}

const EFFORT = [
  [0, 0.75],
  [0.1, 1],
  [0.3, 0.9],
  [0.42, 0.4],
  [0.6, 0.12],
  [0.88, 0],
] as const

export const effortAt = (at: number) => through(EFFORT, at)

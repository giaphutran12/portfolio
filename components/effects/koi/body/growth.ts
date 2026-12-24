import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import { spline } from './along-line'

export interface LegGrowth {
  grown: number
  claws: number
  loose: number
}

export interface Growth {
  unit: number
  length: number
  girth: number
  coat: number
  skull: number
  head: number
  antlers: number
  mane: number
  whiskers: number
  fins: number
  tail: number
  ridge: number
  mark: number
  eyes: number
  side: number
  legs: readonly LegGrowth[]
}

const NO_LEG: LegGrowth = { grown: 0, claws: 0, loose: 1 }

export const KOI: Growth = {
  unit: 60,
  length: 3.7,
  girth: 0,
  coat: 0,
  skull: 0,
  head: 1,
  antlers: 0,
  mane: 0,
  whiskers: 0,
  fins: 1,
  tail: 1,
  ridge: 0,
  mark: 1,
  eyes: 0,
  side: 0,
  legs: [NO_LEG, NO_LEG, NO_LEG, NO_LEG],
}

const FULL_LEG: LegGrowth = { grown: 1, claws: 1, loose: 1 }

export const DRAGON: Growth = {
  unit: 60,
  length: 55,
  girth: 1,
  coat: 1,
  skull: 1,
  head: 1,
  antlers: 1,
  mane: 1,
  whiskers: 1,
  fins: 0,
  tail: 0,
  ridge: 1,
  mark: 0,
  eyes: 1,
  side: 1,
  legs: [FULL_LEG, FULL_LEG, FULL_LEG, FULL_LEG],
}

const read = (table: readonly number[], share: number) => {
  const place = clamp(share) * (table.length - 1)
  const i = Math.min(table.length - 2, Math.floor(place))
  const b = table[i] ?? 0
  const c = table[i + 1] ?? 0
  const a = i > 0 ? (table[i - 1] ?? 0) : b
  return Math.max(0, spline(a, b, c, table[i + 2] ?? c, place - i))
}

const KOI_WIDTH = [
  0.5, 0.56, 0.583, 0.575, 0.535, 0.475, 0.4, 0.31, 0.225, 0.155, 0.11,
] as const
const KOI_DEPTH = [
  0.42, 0.54, 0.585, 0.6, 0.56, 0.5, 0.415, 0.33, 0.25, 0.19, 0.16,
] as const
const ROPE = [
  0.63, 0.635, 0.63, 0.62, 0.6, 0.56, 0.515, 0.475, 0.45, 0.435, 0.43, 0.43,
  0.43, 0.42, 0.39, 0.345, 0.295, 0.24, 0.18, 0.115, 0.02,
] as const

export const ropeAt = (share: number) =>
  read(ROPE, share) * mix(0.62, 1, rise(0, 0.034, share))

export function girthAt(girth: number, share: number): [number, number] {
  const rope = ropeAt(share)
  return [
    mix(read(KOI_WIDTH, share), rope, girth),
    mix(read(KOI_DEPTH, share), rope, girth),
  ]
}

const FIN_SEATS = [0.05, 0.05, 0.46, 0.46] as const

export const FREE_SEATS = [0.08, 0.08, 0.56, 0.56] as const

export const seatAt = (leg: number, grown: number, girth: number) =>
  mix(FIN_SEATS[leg] ?? 0, grown, girth)

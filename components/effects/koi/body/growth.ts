import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'

/** How grown one leg is. */
export interface LegGrowth {
  /** 0 a fin, 1 a leg. */
  grown: number
  claws: number
  /** 0 as in the finished pose, 1 as in flight. */
  loose: number
}

/**
 * How far every part is on its way from koi to dragon. Each has a number of
 * its own, so they can come one after the other, stop, and go back.
 */
export interface Growth {
  /** Pixels in one unit of the body, before the creature's own size. */
  unit: number
  /** Body behind the head, in units. */
  length: number
  /** Shape of the body: 0 deep in front and slim behind, 1 a long rope. */
  girth: number
  /** What is painted on the skin. */
  coat: number
  skull: number
  /** Size of the head against that of the finished pose, 1 is all of it. */
  head: number
  antlers: number
  mane: number
  whiskers: number
  /** Side fins, 1 for a koi. */
  fins: number
  /** The fan of the tail, 1 for a koi. */
  tail: number
  /** Flames along the back. */
  ridge: number
  /** The dark patch on the head of this koi. */
  mark: number
  eyes: number
  /** 0 seen from above, 1 seen from the side. */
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
  const a = table[Math.max(0, i - 1)] ?? 0
  const b = table[i] ?? 0
  const c = table[i + 1] ?? 0
  const d = table[Math.min(table.length - 1, i + 2)] ?? 0
  const t = place - i
  return Math.max(
    0,
    0.5 *
      (2 * b +
        (c - a) * t +
        (2 * a - 5 * b + 4 * c - d) * t * t +
        (3 * b - a - 3 * c + d) * t * t * t)
  )
}

/** Half width and half depth of a koi along its body, in units. */
const KOI_WIDTH = [
  0.5, 0.56, 0.583, 0.575, 0.535, 0.475, 0.4, 0.31, 0.225, 0.155, 0.11,
] as const
const KOI_DEPTH = [
  0.42, 0.54, 0.585, 0.6, 0.56, 0.5, 0.415, 0.33, 0.25, 0.19, 0.16,
] as const
/** The same for the dragon, which is as deep as it is wide. */
const ROPE = [
  0.63, 0.635, 0.63, 0.62, 0.6, 0.56, 0.515, 0.475, 0.45, 0.435, 0.43, 0.43,
  0.43, 0.42, 0.39, 0.345, 0.295, 0.24, 0.18, 0.115, 0.02,
] as const

/** The neck is slim for a short way, then the body is there at once. */
export const ropeAt = (share: number) =>
  read(ROPE, share) * mix(0.62, 1, rise(0, 0.034, share))

export function girthAt(girth: number, share: number): [number, number] {
  const rope = ropeAt(share)
  return [
    mix(read(KOI_WIDTH, share), rope, girth),
    mix(read(KOI_DEPTH, share), rope, girth),
  ]
}

/** Where the fins sit that the legs grow out of, on a koi. */
export const FIN_SEATS = [0.05, 0.05, 0.46, 0.46] as const

/**
 * Where the legs sit in the air: two pairs, at the places of the finished pose.
 * A leg that moved along the body while the reader scrolls would run back and
 * forth. The body grows between the pairs instead.
 */
export const FREE_SEATS = [0.08, 0.08, 0.56, 0.56] as const

/** A leg keeps its place on the body. Only the body between them grows. */
export const seatAt = (leg: number, grown: number, girth: number) =>
  mix(FIN_SEATS[leg] ?? 0, grown, girth)

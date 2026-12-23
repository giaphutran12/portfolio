import { chance, clamp, mix, rise } from './numbers'
import type { Vec } from './sculpt/clay'
import type { StrandPlan } from './strands'

/** How each part grows between koi (0) and dragon (1). */
export interface Growth {
  /** Shape of the skull, 0 to 1. */
  skull: number
  /** Pixels in one unit of the body, before the creature's own size. */
  unit: number
  /** Body behind the head, in units. */
  length: number
  mane: number
  whiskers: number
  fins: number
  tail: number
  legs: number
  ridge: number
  /** 0 seen from above, 1 seen from the side. */
  side: number
}

export function growthAt(dragon: number): Growth {
  return {
    skull: rise(0.04, 0.7, dragon),
    unit: mix(60, 104, rise(0, 0.95, dragon)),
    length: mix(3.7, 14.2, dragon ** 1.25),
    mane: rise(0.22, 0.95, dragon),
    whiskers: mix(0.2, 1, rise(0.05, 0.8, dragon)),
    fins: 1 + 0.75 * rise(0.05, 0.4, dragon) - 1.75 * rise(0.5, 0.8, dragon),
    tail: mix(1, 1.35, rise(0, 0.5, dragon)) - 0.5 * rise(0.6, 1, dragon),
    legs: rise(0.5, 0.92, dragon),
    ridge: rise(0.1, 0.7, dragon),
    side: rise(0.06, 0.62, dragon),
  }
}

type Curve = readonly (readonly [share: number, value: number])[]

const KOI_WIDTH: Curve = [
  [0, 0.5],
  [0.1, 0.56],
  [0.25, 0.585],
  [0.45, 0.5],
  [0.65, 0.35],
  [0.82, 0.2],
  [0.93, 0.13],
  [1, 0.11],
]
const KOI_DEPTH: Curve = [
  [0, 0.42],
  [0.1, 0.54],
  [0.3, 0.6],
  [0.5, 0.5],
  [0.7, 0.33],
  [0.85, 0.22],
  [1, 0.16],
]
const DRAGON_WIDTH: Curve = [
  [0, 0.33],
  [0.05, 0.31],
  [0.1, 0.35],
  [0.16, 0.56],
  [0.2, 0.63],
  [0.27, 0.55],
  [0.38, 0.5],
  [0.5, 0.53],
  [0.57, 0.57],
  [0.64, 0.45],
  [0.76, 0.27],
  [0.88, 0.14],
  [1, 0.02],
]
const DRAGON_DEPTH: Curve = [
  [0, 0.38],
  [0.05, 0.36],
  [0.1, 0.42],
  [0.16, 0.64],
  [0.21, 0.72],
  [0.28, 0.61],
  [0.4, 0.55],
  [0.5, 0.58],
  [0.57, 0.63],
  [0.65, 0.48],
  [0.77, 0.28],
  [0.89, 0.14],
  [1, 0.02],
]

export function read(curve: Curve, share: number): number {
  let from = curve[0] ?? [0, 0]
  for (const spot of curve) {
    if (spot[0] >= share) {
      const part = clamp((share - from[0]) / (spot[0] - from[0] || 1))
      return mix(from[1], spot[1], part * part * (3 - 2 * part))
    }
    from = spot
  }
  return from[1]
}

/** Half width and half depth of the body, in units. */
export function girthAt(dragon: number, share: number): [number, number] {
  const grown = rise(0.05, 0.9, dragon)
  return [
    mix(read(KOI_WIDTH, share), read(DRAGON_WIDTH, share), grown),
    mix(read(KOI_DEPTH, share), read(DRAGON_DEPTH, share), grown),
  ]
}

export type Place = 'head' | 'jaw' | 'tail' | number
export type Growing = 'mane' | 'whiskers' | 'fins' | 'tail' | 'legs'

export interface StrandGroup {
  place: Place
  grows: Growing
  plans: StrandPlan[]
}

const unitWay = (x: number, y: number, z: number): Vec => {
  const size = Math.hypot(x, y, z) || 1
  return [x / size, y / size, z / size]
}

const SIDES = [-1, 1] as const
export const MANE_EACH_SIDE = 10

/** Flames of hair from the crest down to the jaw, on each side. */
export function maneOf(seed: number): StrandGroup[] {
  return SIDES.map((side) => ({
    place: 'head' as const,
    grows: 'mane' as const,
    plans: Array.from({ length: MANE_EACH_SIDE }, (_, i) => {
      const low = i / (MANE_EACH_SIDE - 1)
      const wild = chance(seed + i * 3.7 + side)
      const wide = Math.sin((0.12 + low * 0.62) * Math.PI)
      const isLong = i % 3 !== 1
      return {
        root: [
          0.1 - 0.2 * wild - 0.1 * low,
          mix(0.44, -0.34, low),
          side * (0.05 + 0.3 * wide),
        ],
        way: unitWay(-1, mix(0.95, -0.95, low), side * (0.35 + 0.4 * wide)),
        tip: unitWay(-1, mix(0.7, -0.35, low), side * 0.14),
        length: mix(2.9, 2.0, low) * (0.8 + 0.4 * wild) * (isLong ? 1 : 0.62),
        knots: 9,
        firm: 0.42,
        drag: 2.6,
      }
    }),
  }))
}

/** The mane runs on down the neck. */
export function neckManeOf(seed: number): StrandGroup[] {
  return [0.02, 0.04, 0.062, 0.086, 0.112, 0.14].map((place, i) => ({
    place,
    grows: 'mane',
    plans: SIDES.map((side) => ({
      root: [0, 0.3, side * 0.09],
      way: unitWay(-1, 0.85, side * 0.35),
      tip: unitWay(-1, 0.5, side * 0.1),
      length: (2.3 - i * 0.22) * (0.75 + 0.5 * chance(seed + i * 5.1 + side)),
      knots: 8,
      firm: 0.4,
      drag: 2.8,
    })),
  }))
}

/** Beside the mouth. A koi's snout is much shorter than a dragon's. */
export const whiskerRoot = (skull: number, side: number): Vec => [
  mix(0.84, 1.62, skull),
  mix(-0.04, 0.02, skull),
  side * mix(0.15, 0.2, skull),
]

export function whiskersOf(): StrandGroup[] {
  return SIDES.map((side) => ({
    place: 'head',
    grows: 'whiskers',
    plans: [
      {
        root: whiskerRoot(0, side),
        way: unitWay(0.75, -0.35, side * 1),
        tip: unitWay(-1, 0.25, side * 0.3),
        length: 4.4,
        knots: 8,
        firm: 0.55,
        drag: 2.6,
      },
    ],
  }))
}

export function beardOf(seed: number): StrandGroup[] {
  return SIDES.map((side) => ({
    place: 'jaw',
    grows: 'mane',
    plans: Array.from({ length: 5 }, (_, i) => ({
      root: [1.62 - 0.2 * i, -0.38 - 0.03 * i, side * (0.02 + 0.045 * i)],
      way: unitWay(-0.25 - 0.12 * i, -1, side * 0.12),
      tip: unitWay(-1, -0.55, side * 0.08),
      length: (1.55 - 0.16 * i) * (0.75 + 0.5 * chance(seed + i * 2.3 + side)),
      knots: 7,
      firm: 0.38,
      drag: 3,
    })),
  }))
}

export const PECTORAL_RAYS = 7
export const PELVIC_RAYS = 4
export const TAIL_RAYS = 11

/** Rays of a fin. `Figure` aims them, wide open in a glide, shut in a sprint. */
export function finsOf(): StrandGroup[] {
  const fan = (
    place: number,
    rays: number,
    length: number,
    side: number,
    [out, low]: readonly [number, number]
  ): StrandGroup => ({
    place,
    grows: 'fins',
    plans: Array.from({ length: rays }, (_, i) => {
      const share = i / (rays - 1)
      return {
        root: [0.12 - share * 0.24, -low, side * (out - share * 0.05)],
        way: unitWay(-0.4, -0.1, side),
        tip: unitWay(-1, 0, side * 0.4),
        length:
          length * (0.62 + 0.38 * Math.sin((0.25 + share * 0.6) * Math.PI)),
        knots: 7,
        firm: 0.5,
        drag: 6,
      }
    }),
  })
  return [
    ...SIDES.map((side) => fan(0.05, PECTORAL_RAYS, 1.15, side, [0.5, 0.12])),
    ...SIDES.map((side) => fan(0.46, PELVIC_RAYS, 0.62, side, [0.4, 0.12])),
  ]
}

export function tailOf(): StrandGroup {
  return {
    place: 'tail',
    grows: 'tail',
    plans: Array.from({ length: TAIL_RAYS }, (_, i) => {
      const open = (i / (TAIL_RAYS - 1)) * 2 - 1
      const fork = Math.abs(open)
      return {
        root: [0.08, open * 0.03, open * 0.09],
        way: unitWay(-1, open * 0.36, open * 0.9),
        tip: unitWay(-1, open * 0.1, open * 0.24),
        length: 0.92 + 0.85 * fork ** 1.3,
        knots: 8,
        firm: 0.3,
        drag: 5,
      }
    }),
  }
}

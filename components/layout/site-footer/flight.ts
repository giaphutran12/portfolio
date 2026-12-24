import { chance } from './fallen'
import { clamp } from './numbers'

/** The way down of one petal, from the first moment to the last. */
export interface Flight {
  /** How far it is from its place, in widths of the floor. */
  aside: number
  up: number
  /** How it is turned toward the eye: a matrix, and 1 0 0 1 when it lies. */
  lean: readonly [number, number, number, number]
  /** It comes out of the dark: 0 is black, 1 is the light of its place. */
  lit: number
}

/** The slowest and the fastest way down, in seconds. */
const QUICKEST = 5.5
const SLOWEST = 8.5
/** Over this last share of the way it slows down until it lies. */
const SETTLES = 0.3
const COMES_OUT = 0.16
/** So far it swings to each side, in widths of the drop, and so often. */
const SWING = 0.16
const SWINGS = 1.6

/** So long this petal is on its way. */
export const lastsFor = (petal: number) =>
  QUICKEST + chance(petal, 'pace') * (SLOWEST - QUICKEST)

/** Even speed at first, then slower and slower, and none at the floor. */
function fallenBy(share: number): number {
  const even = 1 - SETTLES / 2
  if (share < 1 - SETTLES) return share / even
  return 1 - (1 - share) ** 2 / (2 * SETTLES * even)
}

/** A turn in space around a leaning axis, as the eye sees it. */
function turned(angle: number, petal: number): Flight['lean'] {
  const [x, y, z] = [
    1,
    0.8 * chance(petal, 'axisY'),
    0.9 * chance(petal, 'axisZ'),
  ]
  const long = Math.hypot(x, y, z)
  const [nx, ny, nz] = [x / long, y / long, z / long]
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return [
    cos + nx * nx * (1 - cos),
    nx * ny * (1 - cos) + nz * sin,
    nx * ny * (1 - cos) - nz * sin,
    cos + ny * ny * (1 - cos),
  ]
}

/**
 * Where a petal is after a share of its way, from 0 to 1. All that moves dies
 * away toward the end, so it lands softly and exactly as it will lie.
 */
export function flightOf(petal: number, share: number, drop: number): Flight {
  const still = clamp(share)
  const left = 1 - still
  const side = chance(petal, 'side') > 0.5 ? 1 : -1
  const swing = Math.sin(
    (still * SWINGS + chance(petal, 'swing')) * Math.PI * 2
  )
  return {
    aside:
      side * drop * (swing * SWING * (1 - still ** 2) ** 2 + 0.2 * left ** 2),
    up: drop * (1 - fallenBy(still)),
    lean: turned(side * (6 + chance(petal, 'roll') * 5) * left ** 2, petal),
    lit: Math.min(1, still / COMES_OUT),
  }
}

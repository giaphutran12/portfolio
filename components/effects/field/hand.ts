import { lerp } from '@/utils/math'
import type { Mark } from './brush'
import { CURRENT_ROWS } from './smoke'
import { lengthOf, type Piece, type Point, pathLength } from './stroke'
import { STEP } from './surface'

/** What one touch does to the water, the current and the ink. */
export interface Marks {
  press: Mark[]
  stir: Mark[]
  ink: Mark[]
}

type Range = readonly [slow: number, fast: number]

interface Touch {
  radius: number
  /** Push on the surface. */
  push: Range
  /** Depth of the groove. */
  groove: Range
  /** Ink left behind. */
  ink: Range
  /** How firmly the water is dragged along. */
  grip: number
}

export const FINGER: Touch = {
  radius: 6.5,
  push: [0.115, 0.75],
  groove: [1, 0.6],
  ink: [0.08, 0.4],
  grip: 0.3,
}

export const KOI: Touch = {
  radius: 8,
  push: [0.09, 0.3],
  groove: [0.22, 0.3],
  ink: [0.015, 0.048],
  grip: 0.12,
}

/** Pixels a second that count as fast. */
const FAST = 1300
/** Below this a touch counts as resting and lets go of the water. */
const SLOW = 70
const RIPPLES_A_SECOND = 4.4
const DROP_RADIUS = 7
const DROP_PUSH = 0.62
const DROP_BEATS = 5.4
const DROP_LIFE = 0.2
/** Share of its own speed a touch gives to the water. */
const DRAG = 0.55

const mix = ([slow, fast]: Range, share: number) => lerp(slow, fast, share)

const trembleOf = (fast: number, clock: number) =>
  1 + 0.8 * (1 - fast) ** 3 * Math.sin(clock * RIPPLES_A_SECOND * 2 * Math.PI)

/**
 * The marks of one step of a touch that went along `run` at `speed` pixels a
 * second. A slow touch trembles a little, which sends small rings. A fast one
 * outruns its own ripples, so they pile up into a V.
 */
export function wakeOf(
  run: readonly Piece[],
  {
    speed,
    clock,
    height,
    touch = FINGER,
  }: { speed: number; clock: number; height: number; touch?: Touch }
): Marks {
  const { radius, grip } = touch
  const fast = Math.min(1, speed / FAST)
  const firm = Math.min(1, speed / SLOW)
  const push = mix(touch.push, fast) * firm * trembleOf(fast, clock)
  const pushPerPixel = push / pathLength(run)
  const cells = (speed * DRAG * CURRENT_ROWS) / height
  const groove = mix(touch.groove, fast) * firm
  const ink = mix(touch.ink, fast) * firm
  return {
    press: run.map((piece) => ({
      ...piece,
      radius,
      one: pushPerPixel * lengthOf(piece),
      two: groove,
      three: 0,
    })),
    stir: run.map((piece) => ({
      ...piece,
      radius: radius * 1.9,
      one: ((piece.to.x - piece.from.x) / lengthOf(piece)) * cells,
      two: ((piece.from.y - piece.to.y) / lengthOf(piece)) * cells,
      three: grip,
    })),
    ink: run.map((piece) => ({
      ...piece,
      radius: radius * (1 + 0.8 * fast),
      one: ink,
      two: 0.1 * fast,
      three: 0,
    })),
  }
}

/** One step of a drop that hit the water `age` seconds ago. */
export function dropMark(at: Point, age: number, strength: number): Mark {
  const beat = Math.cos(age * DROP_BEATS * 2 * Math.PI)
  return {
    from: at,
    to: at,
    radius: DROP_RADIUS,
    one: DROP_PUSH * strength * beat * Math.exp(-age / DROP_LIFE),
    two: age < STEP ? 0.5 * strength : 0,
    three: 1,
  }
}

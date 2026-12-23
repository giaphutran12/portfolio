import type { Mark } from './brush'
import { CURRENT_ROWS } from './smoke'
import type { Piece, Point } from './stroke'
import { STEP } from './surface'

/** What one touch does to the water, the current and the ink. */
export interface Marks {
  press: Mark[]
  stir: Mark[]
  ink: Mark[]
}

interface Touch {
  radius: number
  /** Push on the surface, slow and at full speed. */
  push: readonly [number, number]
  /** Depth of the groove, slow and at full speed. */
  groove: readonly [number, number]
  /** Ink left behind, slow and at full speed. */
  ink: readonly [number, number]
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

const mix = ([from, to]: readonly [number, number], share: number) =>
  from + (to - from) * share

const lengthOf = ({ from, to }: Piece) =>
  Math.hypot(to.x - from.x, to.y - from.y)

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
  const marks: Marks = { press: [], stir: [], ink: [] }
  const total = run.reduce((sum, piece) => sum + lengthOf(piece), 0)
  if (total === 0) return marks
  const fast = Math.min(1, speed / FAST)
  const firm = Math.min(1, speed / SLOW)
  const tremble =
    1 + 0.8 * (1 - fast) ** 3 * Math.sin(clock * RIPPLES_A_SECOND * 2 * Math.PI)
  const push = mix(touch.push, fast) * firm * tremble
  const cells = (speed * DRAG * CURRENT_ROWS) / height

  for (const piece of run) {
    const length = lengthOf(piece)
    if (length === 0) continue
    const { from, to } = piece
    marks.press.push({
      from,
      to,
      radius: touch.radius,
      one: (push * length) / total,
      two: mix(touch.groove, fast) * firm,
      three: 0,
    })
    marks.stir.push({
      from,
      to,
      radius: touch.radius * 1.9,
      one: ((to.x - from.x) / length) * cells,
      two: (-(to.y - from.y) / length) * cells,
      three: touch.grip,
    })
    marks.ink.push({
      from,
      to,
      radius: touch.radius * (1 + 0.8 * fast),
      one: mix(touch.ink, fast) * firm,
      two: 0.1 * fast,
      three: 0,
    })
  }
  return marks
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

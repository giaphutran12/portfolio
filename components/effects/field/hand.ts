import { lerp } from '@/utils/math'
import type { Mark } from './brush'
import { leftAfter } from './numbers'
import { CURRENT_ROWS } from './smoke'
import { lengthOf, type Piece, type Point, pathLength } from './stroke'
import { STEP } from './surface'

export interface Marks {
  press: Mark[]
  stir: Mark[]
  ink: Mark[]
}

type Range = readonly [slow: number, fast: number]

interface Touch {
  radius: number
  push: Range
  groove: Range
  ink: Range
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

interface Motion {
  touch: Touch
  speed: number
  clock: number
  height: number
}

const FAST = 1300
const SLOW = 70
const RIPPLES_A_SECOND = 4.4
const DROP_RADIUS = 7
const DROP_PUSH = 0.62
const DROP_BEATS = 5.4
const DROP_LIFE_SECONDS = 0.2
const DRAG = 0.55

const mix = ([slow, fast]: Range, share: number) => lerp(slow, fast, share)

const trembleOf = (fast: number, clock: number) =>
  1 + 0.8 * (1 - fast) ** 3 * Math.sin(clock * RIPPLES_A_SECOND * 2 * Math.PI)

const fastnessOf = (speed: number) => Math.min(1, speed / FAST)
const firmnessOf = (speed: number) => Math.min(1, speed / SLOW)

function pressOf(run: readonly Piece[], { touch, speed, clock }: Motion) {
  const fast = fastnessOf(speed)
  const firm = firmnessOf(speed)
  const push = mix(touch.push, fast) * firm * trembleOf(fast, clock)
  const pushPerPixel = push / pathLength(run)
  return run.map((piece) => ({
    ...piece,
    radius: touch.radius,
    one: pushPerPixel * lengthOf(piece),
    two: mix(touch.groove, fast) * firm,
    three: 0,
  }))
}

function stirOf(run: readonly Piece[], { touch, speed, height }: Motion) {
  const cells = (speed * DRAG * CURRENT_ROWS) / height
  return run.map((piece) => ({
    ...piece,
    radius: touch.radius * 1.9,
    one: ((piece.to.x - piece.from.x) / lengthOf(piece)) * cells,
    two: ((piece.from.y - piece.to.y) / lengthOf(piece)) * cells,
    three: touch.grip,
  }))
}

function inkOf(run: readonly Piece[], { touch, speed }: Motion) {
  const fast = fastnessOf(speed)
  return run.map((piece) => ({
    ...piece,
    radius: touch.radius * (1 + 0.8 * fast),
    one: mix(touch.ink, fast) * firmnessOf(speed),
    two: 0.1 * fast,
    three: 0,
  }))
}

export function wakeOf(run: readonly Piece[], motion: Motion): Marks {
  return {
    press: pressOf(run, motion),
    stir: stirOf(run, motion),
    ink: inkOf(run, motion),
  }
}

export function dropMark(at: Point, age: number, strength: number): Mark {
  const beat = Math.cos(age * DROP_BEATS * 2 * Math.PI)
  return {
    from: at,
    to: at,
    radius: DROP_RADIUS,
    one: DROP_PUSH * strength * beat * leftAfter(age, DROP_LIFE_SECONDS),
    two: age < STEP ? 0.5 * strength : 0,
    three: 1,
  }
}

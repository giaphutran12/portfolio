import type {
  FlightCourse,
  Motion,
} from '@/components/effects/koi/motion/flight-motion'
import { FASTEST_TURN } from '@/components/effects/koi/motion/flight-motion'
import type { FoodPiece } from '@/components/effects/koi/shared/food'
import {
  type Point,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import {
  shorterTurnOnto,
  wayPast,
} from '@/components/effects/koi/shared/turn-onto'
import { GAPE } from './chewing'

/** What it has to know before it decides how to reach a piece of food. */
export interface FoodSituation {
  motion: Motion
  foodPieces: readonly FoodPiece[]
  view: { width: number; height: number; top: number }
  /** The jaws are so far before the place that flies. */
  neck: number
  /** And so far to the right of its way. The way has to pass beside the food. */
  aside: number
  /** The smallest circle he can fly now, whipping round, in pixels. */
  radiusPx: number
  /** How big it is, 1 on a desktop. All its distances go with that. */
  size: number
}

/** Pixels a second, straight at the food. */
const RUSH = 1150
/** From the pearl to his teeth he is so much quicker than he roams. */
export const WHIPS = 2
/** He rushes only as fast as the turn still to make fits in the way left. */
const TURNS_IN = 3
/** Food that needs a longer turn is passed first, in radians. */
const MOST_TURNING = (225 / 180) * Math.PI
/** Pieces so close together are one mouthful. */
const HANDFUL = 34
/** Seconds before the bite: the jaws begin to open, and are wide open. */
const OPENS = { from: 1, wide: 0.45 } as const

interface Approach {
  piece: FoodPiece
  /** The turn still to make, to the right above 0. */
  turn: number
  distancePx: number
  seconds: number
}

/**
 * How the dragon reaches food: one turn, then straight at it. Food inside the
 * circle he can fly is passed first, and taken on the way back.
 */
export function courseToFood(situation: FoodSituation): FlightCourse | null {
  const nearest = floating(situation)
    .map((piece) => approachTo(piece, situation))
    .toSorted((a, b) => a.seconds - b.seconds)[0]
  if (!nearest) return null
  const { piece, turn, seconds, distancePx } = nearest
  const { motion, size, view, radiusPx } = situation
  const isPassing = Math.abs(turn) > MOST_TURNING
  const turnToMake = isPassing
    ? turnBetween(motion.heading, wayPast(motion, view, radiusPx))
    : turn
  return {
    heading: motion.heading + turnToMake,
    turnToMake,
    nimble: WHIPS,
    speed: Math.max(
      radiusPx * 0.85 * FASTEST_TURN * WHIPS,
      Math.min(RUSH * size, (distancePx * TURNS_IN) / Math.abs(turn))
    ),
    steady: 1,
    jaw: rise(OPENS.from, OPENS.wide, seconds) * GAPE,
    look: piece,
    hungry: rise(OPENS.from, OPENS.wide, seconds),
  }
}

function floating({ foodPieces, view }: FoodSituation): FoodPiece[] {
  return foodPieces.filter(
    ({ isEaten, y }) =>
      !isEaten && y > view.top - 30 && y < view.top + view.height + 60
  )
}

function approachTo(piece: FoodPiece, situation: FoodSituation): Approach {
  const { motion, neck, size, radiusPx } = situation
  const goal = beside(middleOfHandful(piece, situation), situation)
  const turn = shorterTurnOnto(goal, {
    ...motion,
    radiusPx,
    lean: motion.turnSpeed / (FASTEST_TURN * WHIPS),
  })
  const distancePx = Math.max(
    0,
    Math.hypot(goal.x - motion.x, goal.y - motion.y) - neck
  )
  return {
    piece,
    turn,
    distancePx,
    seconds:
      Math.abs(turn) / (FASTEST_TURN * WHIPS) + distancePx / (RUSH * size),
  }
}

/** Where to fly to, so that the jaws come to the food and not the brow. */
const beside = (
  { x, y }: Point,
  { motion: { heading }, aside }: FoodSituation
): Point => ({
  x: x + Math.sin(heading) * aside,
  y: y - Math.cos(heading) * aside,
})

function middleOfHandful(
  piece: FoodPiece,
  { foodPieces, size }: FoodSituation
): Point {
  const handful = foodPieces.filter(
    ({ x, y, isEaten }) =>
      !isEaten && Math.hypot(x - piece.x, y - piece.y) <= HANDFUL * size
  )
  const sum = (values: number[]) => values.reduce((all, one) => all + one, 0)
  return {
    x: sum(handful.map(({ x }) => x)) / handful.length,
    y: sum(handful.map(({ y }) => y)) / handful.length,
  }
}

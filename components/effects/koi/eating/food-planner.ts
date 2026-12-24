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

export interface FoodSituation {
  motion: Motion
  foodPieces: readonly FoodPiece[]
  view: { width: number; height: number; top: number }
  neck: number
  aside: number
  radiusPx: number
  size: number
}

const RUSH = 1150
export const WHIPS = 2
const TURNS_IN = 3
const MOST_TURNING = (225 / 180) * Math.PI
const HANDFUL = 34
const OPENS = { from: 1, wide: 0.45 } as const

interface Approach {
  piece: FoodPiece
  turn: number
  distancePx: number
  seconds: number
}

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

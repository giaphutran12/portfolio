import type { Pose } from '@/components/effects/koi/motion/shortest-turn-path'
import {
  clamp,
  mix,
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'
import type { DanceGround } from './dance-ground'

export const DANCE_TURN = 7.2
export const TOP_SPEED = 5
export const GENTLE_TURN = 1
export const BRAKES_PER_SECOND = 3.5
const SPOT_EVERY = 0.12
const ROOM_TO_TURN = 0.35
const LEAST_PX = 8
const MOST_ROLLS_PER_SECOND = 1.9

export type Range = readonly [least: number, most: number]
export type Gesture = 'shake' | 'stare' | 'whip'

type Way =
  | { ahead: Range }
  | { untilEdge: Range }
  | { turn: Range; radius: Range }
  | { climb: Range; radius: Range }

export type Stroke = Way & {
  speed: Range
  rolls?: Range
  gesture?: Gesture
  isShow?: boolean
}

export interface LaidStroke {
  spots: Point[]
  end: Pose
  lengthPx: number
  speedPx: number
  rolls: number
  isStraight: boolean
  isGentle: boolean
  isShow: boolean
  gesture?: Gesture | undefined
}

export interface Hand {
  side: number
  tightestPx: number
  speedPx: number
  dice: Dice
}

export const drawnFrom = ([least, most]: Range, dice: Dice) =>
  mix(least, most, dice())

export function layStrokes(
  strokes: readonly Stroke[],
  start: Pose,
  ground: DanceGround,
  hand: Hand
): LaidStroke[] {
  let from = start
  let arrivesAtPx = hand.speedPx
  return strokes.map((stroke) => {
    const laid = layStroke(stroke, from, ground, {
      ...hand,
      speedPx: arrivesAtPx,
    })
    from = laid.end
    arrivesAtPx -= laid.lengthPx * BRAKES_PER_SECOND
    return laid
  })
}

function layStroke(
  stroke: Stroke,
  from: Pose,
  ground: DanceGround,
  hand: Hand
): LaidStroke {
  const { dice, tightestPx, speedPx: arrivesAtPx } = hand
  const least = Math.max(tightestPx, arrivesAtPx / DANCE_TURN)
  const { rolls, gesture, speed, isShow = false } = stroke
  const { one, flat } = ground
  const turn = turnOf(stroke, from, hand)
  const radiusPx =
    'radius' in stroke
      ? Math.max(least, drawnFrom(stroke.radius, dice) * one)
      : Number.POSITIVE_INFINITY
  const lengthPx =
    'radius' in stroke
      ? Math.abs(turn) * radiusPx
      : aheadPx(stroke, from, ground, dice)
  const wishPx = drawnFrom(speed, dice) * TOP_SPEED * one
  const speedPx = Math.min(wishPx, DANCE_TURN * radiusPx * flat)
  const mostRolls = (lengthPx / speedPx) * MOST_ROLLS_PER_SECOND
  return {
    ...spotsAlong(from, turn, lengthPx, one * SPOT_EVERY),
    lengthPx,
    speedPx,
    rolls: rolls ? Math.floor(Math.min(drawnFrom(rolls, dice), mostRolls)) : 0,
    isStraight: turn === 0,
    isGentle: speedPx / radiusPx < GENTLE_TURN,
    isShow,
    gesture,
  }
}

function turnOf(stroke: Stroke, { heading }: Pose, { side, dice }: Hand) {
  if ('turn' in stroke) return side * drawnFrom(stroke.turn, dice)
  if (!('climb' in stroke)) return 0
  const climb = clamp(drawnFrom(stroke.climb, dice), -1, 1)
  const level = Math.sqrt(1 - climb ** 2) * (Math.cos(heading) < 0 ? -1 : 1)
  return turnBetween(heading, Math.atan2(-climb, level))
}

function aheadPx(
  stroke: Stroke & ({ ahead: Range } | { untilEdge: Range }),
  from: Pose,
  ground: DanceGround,
  dice: Dice
): number {
  const edgePx = ground.edgeAheadPx(from)
  if ('ahead' in stroke) {
    const wishPx = drawnFrom(stroke.ahead, dice) * ground.one
    if (ground.words || stroke.isShow) return wishPx
    return Math.min(wishPx, Math.max(0, edgePx - ROOM_TO_TURN * ground.one))
  }
  return Math.max(0, edgePx - drawnFrom(stroke.untilEdge, dice) * ground.one)
}

function spotsAlong(
  { x, y, heading }: Pose,
  turn: number,
  lengthPx: number,
  spacingPx: number
): { spots: Point[]; end: Pose } {
  const parts = lengthPx < LEAST_PX ? 0 : Math.ceil(lengthPx / spacingPx)
  const half = turn / Math.max(1, parts) / 2
  const chord = half === 0 ? 1 : Math.sin(half) / half
  const stepPx = (lengthPx / Math.max(1, parts)) * chord
  const spots: Point[] = []
  const end = { x, y, heading }
  for (let part = 0; part < parts; part++) {
    end.heading += half
    end.x += Math.cos(end.heading) * stepPx
    end.y += Math.sin(end.heading) * stepPx
    end.heading += half
    spots.push({ x: end.x, y: end.y })
  }
  return { spots, end }
}

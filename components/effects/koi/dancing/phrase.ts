import type { Flight } from '@/components/effects/koi/flying/flight'
import {
  type Pose,
  shortestTurnPath,
} from '@/components/effects/koi/motion/shortest-turn-path'
import { DOWN, type Point } from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'
import type { DanceGround } from './dance-ground'
import type { Move } from './dance-moves'
import { DANCE_TURN, type LaidStroke, layStrokes, TOP_SPEED } from './strokes'

const LEAD_BENDS = 0.5

export interface Phrase {
  move: Move
  strokes: LaidStroke[]
}

export interface PhraseWish {
  ground: DanceGround
  flight: Flight
  dice: Dice
}

export function phraseOf(
  move: Move,
  { ground, flight, dice }: PhraseWish
): Phrase {
  const hand = {
    side: dice() < 0.5 ? -1 : 1,
    tightestPx: flight.tightest,
    speedPx: move.startAt ? 0 : flight.speed,
    dice,
  }
  if (!move.startAt) {
    return { move, strokes: layStrokes(move.strokes, flight, ground, hand) }
  }
  const start = placedOnGround(move.startAt(dice), hand.side, ground)
  const strokes = flattened(
    layStrokes(move.strokes, start, ground, hand),
    ground
  )
  const lead = leadTo(poseAt(start, strokes, ground), flight, ground)
  return { move, strokes: [lead, ...strokes] }
}

function placedOnGround(
  { x, y, heading }: Pose,
  side: number,
  { centre, one, isTall }: DanceGround
): Pose {
  const across = isTall ? -y * side : x
  const down = isTall ? x : y * side
  return {
    x: centre.x + across * one,
    y: centre.y + down * one,
    heading: heading * side + (isTall ? DOWN : 0),
  }
}

const flatY = (y: number, { centre, flat }: DanceGround) =>
  centre.y + (y - centre.y) * flat

const flattened = (strokes: LaidStroke[], ground: DanceGround) =>
  strokes.map((stroke) => ({
    ...stroke,
    spots: stroke.spots.map(({ x, y }) => ({ x, y: flatY(y, ground) })),
  }))

function poseAt(start: Pose, strokes: LaidStroke[], ground: DanceGround): Pose {
  const y = flatY(start.y, ground)
  const next = strokes[0]?.spots[0] ?? start
  return { x: start.x, y, heading: Math.atan2(next.y - y, next.x - start.x) }
}

function leadTo(end: Pose, flight: Flight, { one }: DanceGround): LaidStroke {
  const radiusPx = Math.max(one * LEAD_BENDS, flight.speed / DANCE_TURN)
  const spots = [
    ...shortestTurnPath(flight, end, radiusPx).map(([x, y]) => ({ x, y })),
    { x: end.x, y: end.y },
  ]
  return {
    spots,
    end,
    lengthPx: lengthOf(flight, spots),
    speedPx: Math.min(TOP_SPEED * one, DANCE_TURN * radiusPx),
    rolls: 0,
    isStraight: false,
    isGentle: false,
    isShow: false,
  }
}

export function lengthOf(from: Point, spots: readonly Point[]): number {
  let last = from
  let sum = 0
  for (const spot of spots) {
    sum += Math.hypot(spot.x - last.x, spot.y - last.y)
    last = spot
  }
  return sum
}

export const entranceOf = (
  { strokes }: Phrase,
  { ground, flight }: PhraseWish
) => ground.entranceOf([flight, ...strokes.flatMap(({ spots }) => spots)])

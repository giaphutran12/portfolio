import type { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import type { Point } from '@/components/effects/koi/shared/numbers'
import type { DanceGround } from './dance-ground'
import { lengthOf, type Phrase, type PhraseWish } from './phrase'
import { DANCE_TURN, type LaidStroke, TOP_SPEED } from './strokes'

const PASSES_THE_KING_AT = 0.5
const SLOW_AT = 0.4
const LEAST_SPOTS = 6
const LONGEST_STRETCH_BODIES = 0.4
const COSTS = {
  outside: 60,
  rude: 30,
  overWords: 2,
  sameSide: 11,
  turning: 28,
  turningRoundWords: 14,
  lead: 0.15,
} as const

interface Mood {
  emptySpace: EmptySpace
  sidePull: number
  overKingPx: number
}

export function costOf(
  phrase: Phrase,
  wish: PhraseWish,
  { emptySpace, sidePull, overKingPx }: Mood
): number {
  const { move, strokes } = phrase
  const { ground, flight } = wish
  const spots = strokes.flatMap((stroke) => stroke.spots)
  if (spots.length < LEAST_SPOTS || hidesHisShow(strokes, ground)) {
    return Number.POSITIVE_INFINITY
  }
  const turningCost = ground.words ? COSTS.turningRoundWords : COSTS.turning
  const middle = average(spots.map(({ x }) => x)) - ground.centre.x
  const leadPx = move.startAt ? lengthOf(flight, strokes[0]?.spots ?? []) : 0
  return (
    COSTS.outside * outsideShare(strokes, spots, ground) +
    COSTS.rude * rudeSpots(phrase, wish, overKingPx) +
    COSTS.overWords * emptySpace.costAlong(spots) +
    COSTS.sameSide * (middle / ground.one) * sidePull +
    turningCost * turningShare(strokes) +
    COSTS.lead * (leadPx / ground.one)
  )
}

const hidesHisShow = (strokes: readonly LaidStroke[], ground: DanceGround) =>
  strokes
    .filter(({ isShow }) => isShow)
    .flatMap(({ spots }) => spots)
    .some((spot) => ground.hidesTheHead(spot))

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)

function turningShare(strokes: readonly LaidStroke[]): number {
  const secondsOf = ({ lengthPx, speedPx }: LaidStroke) => lengthPx / speedPx
  const sum = (some: readonly LaidStroke[]) =>
    some.reduce((seconds, stroke) => seconds + secondsOf(stroke), 0)
  return sum(strokes.filter(({ isGentle }) => !isGentle)) / sum(strokes)
}

function outsideShare(
  strokes: readonly LaidStroke[],
  spots: readonly Point[],
  ground: DanceGround
): number {
  const farPx = spots.map((spot) => ground.outsidePx(spot))
  const outside = average(farPx.map((px) => (px > 0 ? 1 : 0)))
  const past = pastTheEnd(strokes, turnsWithinPx(strokes))
  const along = average(farPx) + ground.outsidePx(past)
  return outside / 2 + along / ground.one
}

const turnsWithinPx = (strokes: readonly LaidStroke[]) =>
  ((strokes.at(-1)?.speedPx ?? 0) / DANCE_TURN) * 1.3

function pastTheEnd(strokes: readonly LaidStroke[], farPx: number): Point {
  const { x, y, heading } = strokes.at(-1)?.end ?? { x: 0, y: 0, heading: 0 }
  return { x: x + Math.cos(heading) * farPx, y: y + Math.sin(heading) * farPx }
}

function rudeSpots(
  { strokes }: Phrase,
  { ground, flight }: PhraseWish,
  overKingPx: number
): number {
  const mostPx = flight.animalBody.length * LONGEST_STRETCH_BODIES
  const spots = strokes.flatMap((stroke) => stroke.spots)
  const tooSlow = strokes.filter(
    (stroke, i) =>
      !passesTheKingFast(
        stroke,
        strokes[i - 1]?.speedPx ?? flight.speed,
        ground
      )
  )
  const nearTheKing = tooSlow.flatMap((stroke) => stroke.spots)
  return (
    nearTheKing.filter((spot) => ground.isOverTheKing(spot)).length +
    spots.filter((spot) => ground.isUnderTheHeader(spot)).length +
    spotsPastStretch(spots, mostPx, (spot) => ground.outsidePx(spot) > 0) +
    spotsPastStretch(
      spots,
      mostPx,
      (spot) => ground.isOverTheKing(spot),
      overKingPx
    ) +
    slowUnseen(strokes, ground)
  )
}

function passesTheKingFast(
  { speedPx }: LaidStroke,
  comesAtPx: number,
  { one }: DanceGround
): boolean {
  const topPx = TOP_SPEED * one
  return speedPx > PASSES_THE_KING_AT * topPx && comesAtPx > SLOW_AT * topPx
}

function spotsPastStretch(
  spots: readonly Point[],
  mostPx: number,
  isIn: (spot: Point) => boolean,
  behindPx = 0
): number {
  let stretchPx = behindPx
  let last = spots[0]
  let count = 0
  for (const spot of spots) {
    const stepPx = last ? Math.hypot(spot.x - last.x, spot.y - last.y) : 0
    stretchPx = isIn(spot) ? stretchPx + stepPx : 0
    if (stretchPx > mostPx) count++
    last = spot
  }
  return count
}

const slowUnseen = (strokes: readonly LaidStroke[], ground: DanceGround) =>
  strokes
    .filter(({ speedPx }) => speedPx < SLOW_AT * TOP_SPEED * ground.one)
    .flatMap(({ spots }) => spots)
    .filter((spot) => ground.outsidePx(spot) > 0).length

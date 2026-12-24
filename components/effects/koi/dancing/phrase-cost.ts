import type { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import type { Point } from '@/components/effects/koi/shared/numbers'
import type { DanceGround } from './dance-ground'
import { lengthOf, type Phrase, type PhraseWish } from './phrase'
import { DANCE_TURN, type LaidStroke, TOP_SPEED } from './strokes'

const PASSES_THE_KING_AT = 0.5
const COMES_TO_THE_KING_AT = 0.4
const LEAST_SPOTS = 6
const COSTS = {
  outside: 60,
  rude: 30,
  overWords: 2,
  sameSide: 11,
  turning: 14,
  lead: 0.15,
} as const

export function costOf(
  phrase: Phrase,
  wish: PhraseWish,
  { emptySpace, sidePull }: { emptySpace: EmptySpace; sidePull: number }
): number {
  const { move, strokes } = phrase
  const { ground, flight } = wish
  const spots = strokes.flatMap((stroke) => stroke.spots)
  if (spots.length < LEAST_SPOTS) return Number.POSITIVE_INFINITY
  const middle = average(spots.map(({ x }) => x)) - ground.centre.x
  const leadPx = move.startAt ? lengthOf(flight, strokes[0]?.spots ?? []) : 0
  return (
    COSTS.outside * outsideShare(strokes, spots, ground) +
    COSTS.rude * rudeSpots(phrase, wish) +
    COSTS.overWords * emptySpace.costAlong(spots) +
    COSTS.sameSide * (middle / ground.one) * sidePull +
    COSTS.turning * turningShare(strokes) +
    COSTS.lead * (leadPx / ground.one)
  )
}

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
  { ground, flight }: PhraseWish
): number {
  const spots = strokes.flatMap((stroke) => stroke.spots)
  const slowOrBent = strokes.filter(
    (stroke, i) =>
      !passesTheKingFast(
        stroke,
        strokes[i - 1]?.speedPx ?? flight.speed,
        ground
      )
  )
  const turnsPx = turnsWithinPx(strokes)
  const ends = [0, turnsPx / 2, turnsPx].map((px) => pastTheEnd(strokes, px))
  const nearTheKing = [...slowOrBent.flatMap((stroke) => stroke.spots), ...ends]
  return (
    nearTheKing.filter((spot) => ground.isOverTheKing(spot)).length +
    spots.filter((spot) => ground.isUnderTheHeader(spot)).length +
    spots.filter((spot) => ground.outsidePx(spot) > ground.one).length +
    unseenShow(strokes, ground)
  )
}

function passesTheKingFast(
  { isStraight, speedPx }: LaidStroke,
  comesAtPx: number,
  { one }: DanceGround
): boolean {
  const topPx = TOP_SPEED * one
  return (
    isStraight &&
    speedPx > PASSES_THE_KING_AT * topPx &&
    comesAtPx > COMES_TO_THE_KING_AT * topPx
  )
}

const unseenShow = (strokes: readonly LaidStroke[], ground: DanceGround) =>
  strokes
    .filter(({ gesture }) => gesture === 'shake' || gesture === 'stare')
    .flatMap(({ spots }) => spots)
    .filter((spot) => ground.outsidePx(spot) > 0).length

import type { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import type { Flight } from '@/components/effects/koi/flying/flight'
import {
  type AreaClaims,
  flyingAreaFor,
  lastWordsInWindow,
} from '@/components/effects/koi/flying/flying-area'
import { FASTEST_TURN } from '@/components/effects/koi/motion/flight-motion'
import {
  type Pose,
  shortestTurnPath,
} from '@/components/effects/koi/motion/shortest-turn-path'
import { SmoothPath } from '@/components/effects/koi/motion/smooth-path'
import {
  clamp,
  mix,
  type Point,
  rise,
} from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import {
  HEADER_PX,
  type WindowView,
} from '@/components/effects/koi/shared/window-view'
import {
  FIGURES,
  FLIPS,
  LAP,
  type Move,
  ROUND_AND_ACROSS,
  spotsOf,
} from './dance-moves'

/** Quickest he turns in the dance, in radians a second: a loop in 1.2 seconds. */
export const DANCE_TURN = 5.4
/** Quickest he flies, in halves of the shorter side of his ground a second. */
const TOP_SPEED = 4
const BEND_PX = 80
/** He falls through the low part of a move so much faster, and climbs slower. */
const FALLS = 0.2
/** The side of his body that the reader sees, back to the inside of the bend. */
const BANKS = 1.42
const JAW = 0.45
/** So far his head reaches to the side of his line, in units of the body. */
const HEAD_UNITS = 2.1
/** How many ways into a move he looks at. */
const WAYS_TO_TRY = 16
/** Against one pixel of the way there: a pixel out of the window, words he covers, and chance. */
const HEEDS_EDGE = 4
const HEEDS_WORDS = 900
const CHANCE = 260

/** Where he dances. All of it comes from the page. */
export interface Floor extends AreaClaims {
  view: WindowView
  emptySpace: EmptySpace
  /** Where the reader points. */
  gaze: Point | null
}

interface DanceArea {
  /** Half of its shorter side. */
  one: number
  wide: number
  high: number
  /** 1 as a move is drawn, less when it is pressed flat. */
  flat: number
  centre: Point
}

interface Line {
  move: Move
  path: SmoothPath
  /** The share of the path after which the move itself begins. */
  from: number
  one: number
  cost: number
}

/**
 * The dance of the dragon while nobody scrolls. One drawn line leads from where
 * he is through the next move, and he flies along it: a flip, a figure, a flip.
 * Round the last words he flies laps, and right across them.
 */
export class Dance {
  private readonly dice: Dice
  private flips: readonly Move[] = []
  private figures: readonly Move[] = []
  private dealt = 0
  private line: Line | null = null
  private share = 0
  private isRoundWords = false
  /** 1 with his back to the inside of a bend to the right. */
  private bankSide = 1

  constructor(dice: Dice) {
    this.dice = dice
  }

  get name(): string {
    return this.line?.move.name ?? ''
  }

  get isOn(): boolean {
    return this.line !== null
  }

  stop() {
    this.line = null
  }

  /** The window moved, and the line in it. */
  shift(along: number) {
    this.line?.path.shift(0, along)
  }

  /** One tick of the dance, no faster than `most` pixels a second. */
  perform(
    seconds: number,
    flight: Flight,
    floor: Floor,
    most = Number.POSITIVE_INFINITY
  ) {
    this.noticeTheWords(floor)
    if (!this.line || this.isOver(this.line, flight.speed * seconds)) {
      this.line = this.nextLine(flight, floor)
      this.share = 0
      flight.startPath()
    }
    const { path, one } = this.line
    this.share = flight.follow(seconds, path, {
      speed:
        this.fallAt(flight, floor) *
        Math.min(
          most,
          TOP_SPEED * one,
          this.bendAhead(this.line, flight.speed)
        ),
      eager: 3,
      jaw: JAW,
      nimble: (DANCE_TURN * 1.3) / FASTEST_TURN,
      roll: this.rollOn(this.line, flight.turnSpeed),
      ...(floor.gaze ? { look: floor.gaze } : {}),
    })
  }

  /** How fast he can fly round the next bends, in pixels a second. */
  private bendAhead({ path }: Line, speed: number): number {
    const at = this.share * path.length
    const turns = [0, 0.1, 0.2, 0.3].map((seconds) =>
      path.turnAt(at + seconds * speed, BEND_PX)
    )
    return (DANCE_TURN * BEND_PX) / Math.max(1e-3, ...turns)
  }

  private isOver({ path }: Line, stepPx: number): boolean {
    return (1 - this.share) * path.length < stepPx
  }

  private noticeTheWords(floor: Floor) {
    const isRoundWords = lastWordsInWindow(floor, floor.view) !== null
    if (isRoundWords !== this.isRoundWords) this.stop()
    this.isRoundWords = isRoundWords
  }

  private fallAt({ y }: Flight, { view }: Floor): number {
    const depth = clamp((y - view.top) / view.height)
    return mix(1 - FALLS, 1 + FALLS, depth)
  }

  /** As a plane in a loop: his back keeps to the inside of the bend. */
  private rollOn({ move, from }: Line, turnSpeed: number): number {
    const { rolls = 0 } = move
    const done = rolls * rise(from, 1, this.share)
    if (done === 0 && Math.abs(turnSpeed) > 1) {
      this.bankSide = Math.sign(turnSpeed)
    }
    return this.bankSide * (BANKS + done * Math.PI * 2)
  }

  /** The shortest way into the next move that leaves the words free. */
  private nextLine(flight: Flight, floor: Floor): Line {
    const move = this.isRoundWords ? ROUND_AND_ACROSS : this.deal()
    const ground = this.groundIn(floor, flight)
    const lines = Array.from({ length: WAYS_TO_TRY }, (_, way) =>
      this.lineInto(move, way, ground, flight, floor.emptySpace)
    )
    return lines.reduce((best, line) => (line.cost < best.cost ? line : best))
  }

  private groundIn(floor: Floor, flight: Flight): DanceArea {
    const { view } = floor
    const area = flyingAreaFor(floor, view)
    const wide = view.width * area.wide
    const high = view.height * area.high
    const one = Math.min(wide, high) / 2
    const down = view.height * area.y
    const { flat, lower } = this.isRoundWords
      ? lapBelowTheHeader(one, down, view.height, flight)
      : { flat: 1, lower: 0 }
    const centre = { x: view.width * area.x, y: view.top + down + lower }
    return { one, wide, high, flat, centre }
  }

  private lineInto(
    move: Move,
    way: number,
    ground: DanceArea,
    flight: Flight,
    emptySpace: EmptySpace
  ): Line {
    const jitter = this.isRoundWords ? 0 : 1
    const spots = laidOut(spotsOf(move), ground, {
      along: way % 2 === 0 ? 1 : -1,
      across: way % 4 < 2 ? 1 : -1,
      aside: {
        x: jitter * (this.dice() - 0.5),
        y: jitter * (this.dice() - 0.5),
      },
    })
    const { one } = ground
    const radius = Math.max(one / 2, flight.speed / DANCE_TURN)
    const there = shortestTurnPath(flight, poseAt(spots), radius)
    const line = [...there.map(([x, y]) => ({ x, y })), ...spots]
    const path = sinkingPath(flight, line)
    const own = one * lengthOf(spotsOf(move))
    const cost =
      path.length -
      own +
      shareOutside(line, ground) * path.length * HEEDS_EDGE +
      emptySpace.costAlong(spots) * HEEDS_WORDS +
      this.dice() * CHANCE
    return { move, path, one, from: clamp(1 - own / path.length), cost }
  }

  /** A flip follows a figure, and a figure a flip. */
  private deal(): Move {
    if (this.dealt === 0) {
      this.flips = shuffled(FLIPS, this.dice)
      this.figures = shuffled(FIGURES, this.dice)
    }
    const cards = this.dealt % 2 === 0 ? this.flips : this.figures
    const card = Math.floor(this.dealt / 2) % cards.length
    this.dealt += 1
    return cards[card] ?? FLIPS[0]
  }
}

/** His own order of the moves, another in every life. */
const shuffled = (moves: readonly Move[], dice: Dice): Move[] =>
  moves
    .map((move) => ({ move, at: dice() }))
    .toSorted((a, b) => a.at - b.at)
    .map(({ move }) => move)

function lengthOf(spots: readonly Point[]): number {
  return spots.reduce((sum, { x, y }, i) => {
    const last = spots[i - 1] ?? { x, y }
    return sum + Math.hypot(x - last.x, y - last.y)
  }, 0)
}

function poseAt(spots: readonly Point[]): Pose {
  const [first = { x: 0, y: 0 }, next = first] = spots
  return { ...first, heading: Math.atan2(next.y - first.y, next.x - first.x) }
}

/** From the height he flies at down to the page. */
const sinkingPath = ({ spot, z }: Flight, line: readonly Point[]) =>
  new SmoothPath([
    spot,
    ...line.map(({ x, y }, i): Vec => [x, y, z * (1 - (i + 1) / line.length)]),
  ])

const shareOutside = (
  line: readonly Point[],
  { centre, wide, high }: DanceArea
): number =>
  line.filter(
    ({ x, y }) =>
      Math.abs(x - centre.x) > wide / 2 || Math.abs(y - centre.y) > high / 2
  ).length / line.length

/** The lap sits lower and lies flatter until the whole head fits under the bar. */
function lapBelowTheHeader(
  one: number,
  words: number,
  height: number,
  { animalBody, tightest }: Flight
): { flat: number; lower: number } {
  const lapPx = LAP * one
  const headPx = animalBody.unit * HEAD_UNITS
  const roomAt = (centre: number) =>
    Math.min(centre - HEADER_PX, height - centre) - headPx
  const lack = Math.max(0, lapPx - roomAt(words))
  const toMiddle = Math.max(0, (HEADER_PX + height) / 2 - words)
  const lower = Math.min(lack, toMiddle, animalBody.unit)
  const least = (tightest * 2) / one
  const flat = Math.min(1, Math.max(least, roomAt(words + lower) / lapPx))
  return { flat, lower }
}

/** A move on his ground, in pixels: turned upright where it is too wide. */
function laidOut(
  drawn: readonly Point[],
  ground: DanceArea,
  { along, across, aside }: { along: number; across: number; aside: Point }
): Point[] {
  const { one, flat, centre } = ground
  const spots = drawn.map(({ x, y }) => ({ x, y: y * flat }))
  const xs = spots.map(({ x }) => x)
  const ys = spots.map(({ y }) => y)
  const [left, right] = [Math.min(...xs), Math.max(...xs)]
  const [top, low] = [Math.min(...ys), Math.max(...ys)]
  const long = (right - left) * one
  const short = (low - top) * one
  const isUpright = long > ground.wide && ground.high > ground.wide
  const [wide, high] = isUpright ? [short, long] : [long, short]
  const middle = {
    x: centre.x + aside.x * Math.max(0, ground.wide - wide),
    y: centre.y + aside.y * Math.max(0, ground.high - high),
  }
  return spots.map(({ x, y }) => {
    const a = (x - (left + right) / 2) * one * along
    const b = (y - (top + low) / 2) * one * across
    return isUpright
      ? { x: middle.x + b, y: middle.y + a }
      : { x: middle.x + a, y: middle.y + b }
  })
}

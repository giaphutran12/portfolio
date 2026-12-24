import type { Box } from '@/components/effects/koi/shared/box'
import { TICK } from '@/components/effects/koi/shared/clock'
import {
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import { World } from '@/components/effects/koi/world/world'
import { COMPUTER, PHONE, type Screen } from './page'

const TOP_PX = 40_000
const SETTLES_SECONDS = 4
const WINDOW_SECONDS = 12
const TURNS = 1

const HALF_WORDS = new Map<Screen, Point>([
  [COMPUTER, { x: 478, y: 60 }],
  [PHONE, { x: 152, y: 20 }],
])

export type Place =
  | 'over the page'
  | 'at the last words'
  | 'in the last picture'

export interface RestShow {
  moves: string[]
  turningShare: number
  leftShare: number
  headOutShare: number
  longestGoneSeconds: number
  longestPassSeconds: number
  bentOverKingShare: number
  slowestOverKingPx: number
}

export interface WordsShow {
  secondsPerLap: number
  fewestLaps: number
  fewestCrossings: number
  longestWaitSeconds: number
}

const SILENT = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function kingIn({ view }: World, { width, height }: Screen): Box {
  const isPhone = height > width
  const share = isPhone ? 0.5 : 0.9
  return {
    left: 0,
    top: view.top + height * (1 - share),
    width: isPhone ? width : width / 2,
    height: height * share,
  }
}

export function openDance(screen: Screen, seed: number, place: Place) {
  const { width, height } = screen
  const view = { width, height, top: TOP_PX }
  const world = new World(view, SILENT, { seed, most: 0 })
  const fall = { top: 1000, bottom: 1000 + height }
  world.river.lay({ width, height: 100_000, fall })
  world.fallScene.planCamera(width, height)
  world.fallStretch = { start: 1000, travel: 2000 }
  world.start(TOP_PX)
  if (place === 'at the last words') {
    world.lastWords = { x: width / 2, y: world.view.top + height / 2 }
  }
  if (place === 'in the last picture') world.people = kingIn(world, screen)
  for (let i = 0; i < SETTLES_SECONDS / TICK; i++) world.tick(TOP_PX)
  return world
}

export const tickAtRest = (world: World) => world.tick(TOP_PX)

interface Dancer {
  pilot: { dance: { name: string; phrase: { name: string } | null } }
}

const moveOf = (world: World): string =>
  (world as unknown as Dancer).pilot.dance.name

export const isDancing = (world: World): boolean => moveOf(world) !== ''

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

function fewestInAnyWindow<T>(
  moments: readonly T[],
  count: (seen: readonly T[]) => number
): number {
  const wide = WINDOW_SECONDS / TICK
  let fewest = Number.POSITIVE_INFINITY
  for (let from = 0; from + wide <= moments.length; from += 30) {
    fewest = Math.min(fewest, count(moments.slice(from, from + wide)))
  }
  return fewest
}

export function movesOf(world: World): () => string[] {
  const moves: string[] = []
  let last: unknown = null
  return () => {
    const { phrase } = (world as unknown as Dancer).pilot.dance
    if (phrase && phrase !== last) moves.push(phrase.name)
    last = phrase
    return moves
  }
}

export function watchRest(
  screen: Screen,
  seed: number,
  place: Place,
  seconds = 120
): RestShow {
  const world = openDance(screen, seed, place)
  const { flight, mainAnimal, view } = world
  const king = place === 'in the last picture' ? kingIn(world, screen) : null
  const isIn = ({ x, y }: Point, { left, top, width, height }: Box) =>
    x > left && x < left + width && y > top && y < top + height
  const window = { left: 0, top: view.top, ...screen }
  const noteMove = movesOf(world)
  const seen = { turning: 0, left: 0, headOut: 0, overKing: 0, bent: 0 }
  const longest = { gone: 0, pass: 0 }
  let slowestOverKingPx = Number.POSITIVE_INFINITY
  let gone = 0
  let pass = 0
  let { heading } = flight
  const ticks = Math.round(seconds / TICK)
  for (let i = 0; i < ticks; i++) {
    tickAtRest(world)
    noteMove()
    const isTurning =
      Math.abs(turnBetween(heading, flight.heading)) / TICK > TURNS
    heading = flight.heading
    if (isTurning) seen.turning++
    if (flight.x < screen.width / 2) seen.left++
    if (!isIn(flight, window)) seen.headOut++
    const isGone = !mainAnimal.animalBody.spine.some((at) => isIn(at, window))
    gone = isGone ? gone + TICK : 0
    longest.gone = Math.max(longest.gone, gone)
    const isOverKing = king !== null && isIn(flight, king)
    pass = isOverKing ? pass + TICK : 0
    longest.pass = Math.max(longest.pass, pass)
    if (!isOverKing) continue
    seen.overKing++
    if (isTurning) seen.bent++
    slowestOverKingPx = Math.min(slowestOverKingPx, flight.speed)
  }
  return {
    moves: noteMove(),
    turningShare: seen.turning / ticks,
    leftShare: seen.left / ticks,
    headOutShare: seen.headOut / ticks,
    longestGoneSeconds: longest.gone,
    longestPassSeconds: longest.pass,
    bentOverKingShare: seen.bent / Math.max(1, seen.overKing),
    slowestOverKingPx,
  }
}

const isWithin = ({ x, y }: Point, half: Point) =>
  Math.abs(x) < half.x && Math.abs(y) < half.y

const wentThrough = (entry: Point, exit: Point, half: Point) =>
  entry.x * exit.x < 0 ||
  (entry.y * exit.y < 0 && Math.abs(entry.y - exit.y) >= half.y)

class LapCount {
  readonly laps: number[] = []
  readonly lapEnds: number[] = []
  readonly crossings: number[] = []
  private readonly half: Point
  private angle: number
  private wound = 0
  private since = 0
  private entry: Point | null = null

  constructor(half: Point, from: Point) {
    this.half = half
    this.angle = Math.atan2(from.y, from.x)
  }

  note(tick: number, at: Point) {
    const isOver = isWithin(at, this.half)
    this.wind(tick, at, isOver)
    if (isOver) this.entry ??= at
    else this.leaveWords(tick, at)
  }

  private wind(tick: number, at: Point, isOver: boolean) {
    const angle = Math.atan2(at.y, at.x)
    const by = turnBetween(this.angle, angle)
    this.angle = angle
    if (isOver || by * this.wound < 0) this.unwind(tick)
    else this.wound += by
    if (Math.abs(this.wound) < Math.PI * 2) return
    this.laps.push(tick * TICK - this.since)
    this.lapEnds.push(tick)
    this.unwind(tick)
  }

  private unwind(tick: number) {
    this.wound = 0
    this.since = tick * TICK
  }

  private leaveWords(tick: number, at: Point) {
    const { entry, half, crossings } = this
    if (entry && wentThrough(entry, at, half)) crossings.push(tick)
    this.entry = null
  }
}

function longestWait(marks: readonly number[], ticks: number): number {
  const stops = [0, ...marks, ticks]
  const waits = stops.slice(1).map((at, i) => (at - (stops[i] ?? 0)) * TICK)
  return Math.max(...waits)
}

export function watchWords(
  screen: Screen,
  seed: number,
  seconds = 36
): WordsShow {
  const world = openDance(screen, seed, 'at the last words')
  const { flight, lastWords } = world
  const words = lastWords ?? { x: 0, y: 0 }
  const fromWords = () => ({ x: flight.x - words.x, y: flight.y - words.y })
  const half = HALF_WORDS.get(screen) ?? { x: 0, y: 0 }
  const count = new LapCount(half, fromWords())
  const ticks = Array.from({ length: Math.round(seconds / TICK) }, (_, i) => i)
  for (const tick of ticks) {
    tickAtRest(world)
    count.note(tick, fromWords())
  }
  const { laps, lapEnds, crossings } = count
  const within = (marks: readonly number[]) => (seen: readonly number[]) =>
    marks.filter((i) => i >= (seen[0] ?? 0) && i <= (seen.at(-1) ?? 0)).length
  return {
    secondsPerLap: laps.length > 0 ? average(laps) : Number.POSITIVE_INFINITY,
    fewestLaps: fewestInAnyWindow(ticks, within(lapEnds)),
    fewestCrossings: fewestInAnyWindow(ticks, within(crossings)),
    longestWaitSeconds: longestWait(crossings, ticks.length),
  }
}

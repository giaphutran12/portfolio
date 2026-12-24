import { TICK } from '@/components/effects/koi/shared/clock'
import type { Point } from '@/components/effects/koi/shared/numbers'
import { turnBetween } from '@/components/effects/koi/shared/numbers'
import { World } from '@/components/effects/koi/world/world'
import { COMPUTER, PHONE, type Screen } from './page'

const TOP_PX = 40_000
const SETTLES_SECONDS = 4
const WINDOW_SECONDS = 12
const LEAST_SEEN_SECONDS = 0.8
const LEAST_FLIP_SECONDS = 0.1

const HALF_WORDS = new Map<Screen, Point>([
  [COMPUTER, { x: 478, y: 60 }],
  [PHONE, { x: 152, y: 20 }],
])

interface Moment {
  move: string
  isUpsideDown: boolean
  isCruising: boolean
  lengthsPerSecond: number
}

export interface RestShow {
  fewestMoves: number
  fewestFlips: number
  lengthsPerSecond: number
  cruisingShare: number
}

export interface WordsShow {
  secondsPerLap: number
  fewestLaps: number
  fewestCrossings: number
  longestWaitSeconds: number
}

export function openDance(screen: Screen, seed: number, atWords: boolean) {
  const { width, height } = screen
  const silent = {
    splash: () => undefined,
    ring: () => undefined,
    streak: () => undefined,
  }
  const view = { width, height, top: TOP_PX }
  const world = new World(view, silent, { seed, most: 0 })
  world.river.lay({
    width,
    height: 100_000,
    fall: { top: 1000, bottom: 1000 + height },
  })
  world.fallScene.planCamera(width, height)
  world.fallStretch = { start: 1000, travel: 2000 }
  world.start(TOP_PX)
  if (atWords) {
    world.lastWords = { x: width / 2, y: world.view.top + height / 2 }
  }
  for (let i = 0; i < SETTLES_SECONDS / TICK; i++) world.tick(TOP_PX)
  return world
}

export const tickAtRest = (world: World) => world.tick(TOP_PX)

const moveOf = (world: World): string =>
  (world as unknown as { pilot: { dance: { name: string } } }).pilot.dance.name

export const isDancing = (world: World): boolean => moveOf(world) !== ''

function backUp({ flight }: World): number {
  return -Math.sin(flight.roll) * Math.cos(flight.heading)
}

function watch(world: World, seconds: number): Moment[] {
  const { flight, mainAnimal } = world
  const { spine } = mainAnimal.animalBody
  const bodyPx = spine.reduce((sum, { x, y }, i) => {
    const last = spine[i - 1] ?? { x, y }
    return sum + Math.hypot(x - last.x, y - last.y)
  }, 0)
  const headings: number[] = []
  let last = flight.heading
  let turned = 0
  return Array.from({ length: Math.round(seconds / TICK) }, (_, i) => {
    tickAtRest(world)
    turned += turnBetween(last, flight.heading)
    last = flight.heading
    headings.push(turned)
    const lengthsPerSecond = flight.speed / bodyPx
    const before = headings[Math.max(0, i - 60)] ?? 0
    return {
      move: moveOf(world),
      isUpsideDown: backUp(world) < -0.7,
      isCruising: Math.abs(turned - before) < 1 && lengthsPerSecond < 0.5,
      lengthsPerSecond,
    }
  })
}

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

function movesSeen(moments: readonly Moment[]): number {
  const ticks = new Map<string, number>()
  for (const { move } of moments) ticks.set(move, (ticks.get(move) ?? 0) + 1)
  return [...ticks.values()].filter((n) => n * TICK >= LEAST_SEEN_SECONDS)
    .length
}

function flipsSeen(moments: readonly Moment[]): number {
  let flips = 0
  let held = 0
  for (const { isUpsideDown } of moments) {
    held = isUpsideDown ? held + TICK : 0
    if (held >= LEAST_FLIP_SECONDS && held < LEAST_FLIP_SECONDS + TICK) flips++
  }
  return flips
}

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

export function watchRest(
  screen: Screen,
  seed: number,
  seconds = 36
): RestShow {
  const moments = watch(openDance(screen, seed, false), seconds)
  return {
    fewestMoves: fewestInAnyWindow(moments, movesSeen),
    fewestFlips: fewestInAnyWindow(moments, flipsSeen),
    lengthsPerSecond: average(moments.map((m) => m.lengthsPerSecond)),
    cruisingShare: average(moments.map((m) => Number(m.isCruising))),
  }
}

export function watchWords(
  screen: Screen,
  seed: number,
  seconds = 36
): WordsShow {
  const world = openDance(screen, seed, true)
  const { flight, lastWords } = world
  const words = lastWords ?? { x: 0, y: 0 }
  const half = HALF_WORDS.get(screen) ?? { x: 0, y: 0 }
  const angleOf = () => Math.atan2(flight.y - words.y, flight.x - words.x)
  const laps: number[] = []
  const lapEnds: number[] = []
  const crossings: number[] = []
  let wound = 0
  let since = 0
  let angle = angleOf()
  let entry: Point | null = null
  const ticks = Math.round(seconds / TICK)
  for (let i = 0; i < ticks; i++) {
    tickAtRest(world)
    const now = i * TICK
    const next = angleOf()
    const by = turnBetween(angle, next)
    angle = next
    const at = { x: flight.x - words.x, y: flight.y - words.y }
    const isOver = Math.abs(at.x) < half.x && Math.abs(at.y) < half.y
    if (isOver) entry ??= at
    if (isOver || by * wound < 0) {
      wound = 0
      since = now
    } else wound += by
    if (Math.abs(wound) >= Math.PI * 2) {
      laps.push(now - since)
      lapEnds.push(i)
      wound = 0
      since = now
    }
    if (!isOver && entry) {
      const isThrough =
        entry.y * at.y < 0 && Math.abs(entry.y - at.y) >= half.y
          ? true
          : entry.x * at.x < 0
      if (isThrough) crossings.push(i)
      entry = null
    }
  }
  const all = Array.from({ length: ticks }, (_, i) => i)
  const within = (marks: readonly number[]) => (seen: readonly number[]) =>
    marks.filter((i) => i >= (seen[0] ?? 0) && i <= (seen.at(-1) ?? 0)).length
  const stops = [0, ...crossings, ticks]
  const waits = stops.slice(1).map((at, i) => (at - (stops[i] ?? 0)) * TICK)
  return {
    secondsPerLap: laps.length > 0 ? average(laps) : Number.POSITIVE_INFINITY,
    fewestLaps: fewestInAnyWindow(all, within(lapEnds)),
    fewestCrossings: fewestInAnyWindow(all, within(crossings)),
    longestWaitSeconds: Math.max(...waits),
  }
}

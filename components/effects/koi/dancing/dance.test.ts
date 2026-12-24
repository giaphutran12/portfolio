import { describe, expect, test } from 'bun:test'
import {
  openDance,
  tickAtRest,
  watchRest,
  watchWords,
} from '@/components/effects/koi/behaviour-lock/dance-show'
import { COMPUTER, PHONE } from '@/components/effects/koi/behaviour-lock/page'
import { crosses } from '@/components/effects/koi/behaviour-lock/smallest-ring'
import { SPINE_POINTS } from '@/components/effects/koi/body/animal-body'
import { makeDragonRig } from '@/components/effects/koi/falling/fall-scene'

import { TICK } from '@/components/effects/koi/shared/clock'
import {
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { HEADER_PX } from '@/components/effects/koi/shared/window-view'
import { World } from '@/components/effects/koi/world/world'
import type { Dance } from './dance'
import { DANCE_TURN } from './strokes'

const TOP = 40_000
const beast = makeDragonRig()
const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

const LIVES = [2, 5, 11]

const SCREENS = [
  { width: 1440, height: 810, words: { wide: 478, high: 60 } },
  { width: 360, height: 780, words: { wide: 152, high: 20 } },
] as const
type Screen = (typeof SCREENS)[number]
const LIVES_ON_SCREENS = SCREENS.flatMap((screen) =>
  LIVES.map((seed) => [screen.width, seed, screen] as const)
)

function dancing(screen: Screen, { seed = 4, atWords = false } = {}) {
  const { width, height } = screen
  const view = { width, height, top: TOP }
  const world = new World(view, quiet, { seed, most: 0, beast })
  world.river.lay({
    width,
    height: 100_000,
    fall: { top: 1000, bottom: 1000 + height },
  })
  world.fallScene.planCamera(width, height)
  world.fallStretch = { start: 1000, travel: 2000 }
  world.start(TOP)
  if (atWords)
    world.lastWords = { x: width / 2, y: world.view.top + height / 2 }
  for (let i = 0; i < 240; i++) world.tick(TOP)
  return world
}

const danceOf = (world: World): Dance =>
  (world as unknown as { pilot: { dance: Dance } }).pilot.dance

function smallestLoop(line: readonly Point[]): number {
  const spots = line.filter((_, i) => i % 4 === 0)
  let least = Number.POSITIVE_INFINITY
  for (let i = 1; i < spots.length; i++) {
    let far = 0
    for (let k = i + 1; k < spots.length; k++) {
      const [a, b, c, d] = [spots[i - 1], spots[i], spots[k - 1], spots[k]]
      if (!(a && b && c && d)) continue
      far += Math.hypot(d.x - c.x, d.y - c.y)
      if (k > i + 1 && crosses(a, b, c, d)) least = Math.min(least, far)
    }
  }
  return least
}

test.each(
  LIVES_ON_SCREENS
)('%d wide, life %d: at the last words his head stays below the bar of the page', (_width, seed, screen) => {
  const world = dancing(screen, { seed, atWords: true })
  const { flight, view, mainAnimal } = world
  const { unit } = mainAnimal.animalBody
  for (let i = 0; i < 20 / TICK; i++) {
    world.tick(TOP)
    expect(flight.y - view.top).toBeGreaterThan(HEADER_PX + unit * 1.9)
  }
})

test.each([
  [540, 675],
  [820, 700],
  [780, 360],
])('%d by %d: at the last words he stays in a window that is short or square', (width, height) => {
  const world = openDance({ width, height }, 4, 'at the last words')
  const { flight, view } = world
  const ticks = 60 / TICK
  let outside = 0
  for (let i = 0; i < ticks; i++) {
    tickAtRest(world)
    const down = flight.y - view.top
    const isAcross = flight.x > 0 && flight.x < width
    if (!(isAcross && down > 0 && down < height)) outside++
  }
  expect(outside / ticks).toBeLessThan(0.15)
})

const SEEDS = [4, 9, 13]
const LIVES_TO_WATCH = [COMPUTER, PHONE].flatMap((screen) =>
  SEEDS.map((seed) => [screen.width, seed, screen] as const)
)

const repeatsWithinThree = (moves: readonly string[]) =>
  moves.filter((move, i) => moves.slice(Math.max(0, i - 3), i).includes(move))

const repeatsInARow = (entrances: readonly string[]) =>
  entrances.filter((entrance, i) => entrance === entrances[i - 1]).length

describe('two minutes at rest', () => {
  test.each(LIVES_TO_WATCH)(
    '%d wide, life %d: many moves, none soon again, and more than turning',
    (_width, seed, screen) => {
      const show = watchRest(screen, seed, 'over the page')
      expect(repeatsWithinThree(show.moves)).toEqual([])
      expect(new Set(show.moves).size).toBeGreaterThanOrEqual(12)
      expect(show.turningShare).toBeLessThan(0.65)
      expect(show.headOutShare).toBeLessThan(0.12)
      expect(show.hiddenShowTicks).toBe(0)
      expect(show.longestGoneSeconds).toBeLessThan(1.1)
    },
    60_000
  )
})

describe('two minutes in the footer', () => {
  test.each(
    SEEDS
  )('on a computer, life %d: the whole width, and past the king in a flash', (seed) => {
    const show = watchRest(COMPUTER, seed, 'in the last picture')
    expect(show.leftShare).toBeGreaterThan(0.3)
    expect(show.leftShare).toBeLessThan(0.6)
    expect(show.longestPassSeconds).toBeLessThan(1.5)
    expect(show.showOverKingTicks).toBe(0)
    expect(show.hiddenShowTicks).toBe(0)
    expect(repeatsInARow(show.entrances)).toBeLessThanOrEqual(1)
    expect(show.longestGoneSeconds).toBeLessThan(1.1)
  }, 60_000)
})

describe('two seeds', () => {
  const movesIn = (seed: number) =>
    watchRest(COMPUTER, seed, 'over the page', 20).moves

  test('give two dances', () => {
    expect(movesIn(4)).not.toEqual(movesIn(5))
  })

  test('and the same seed gives the same dance', () => {
    expect(movesIn(4)).toEqual(movesIn(4))
  })
})

test.each(LIVES_TO_WATCH)(
  '%d wide, life %d: at the last words fast laps, and across them again and again',
  (_width, seed, screen) => {
    const show = watchWords(screen, seed)
    expect(show.secondsPerLap).toBeLessThan(1.9)
    expect(show.fewestLaps).toBeGreaterThanOrEqual(1)
    expect(show.fewestCrossings).toBeGreaterThanOrEqual(2)
  },
  60_000
)

type Gesturing = { phrase: { gesture?: string } | null }

function watchGesture(gesture: string, seen: (world: World) => void) {
  const world = dancing(SCREENS[0], { seed: 9 })
  const dance = danceOf(world) as unknown as Gesturing
  for (let i = 0; i < 120 / TICK; i++) {
    world.tick(TOP)
    if (dance.phrase?.gesture === gesture) seen(world)
  }
}

describe('what he does with his body', () => {
  test('he freezes and looks the reader in the eye', () => {
    let slowest = Number.POSITIVE_INFINITY
    let facing = 0
    watchGesture('stare', ({ flight, mainAnimal }) => {
      slowest = Math.min(slowest, flight.speed)
      facing = Math.max(facing, mainAnimal.animalBody.head.frame.ahead[2])
    })
    expect(slowest).toBeLessThan(60)
    expect(facing).toBeGreaterThan(0.8)
  }, 60_000)

  test('he whips his tail', () => {
    let far = 0
    watchGesture('whip', ({ flight }) => {
      far = Math.max(far, (flight as unknown as { tailWhip: number }).tailWhip)
    })
    expect(far).toBeGreaterThan(2)
  }, 60_000)
})

describe.each([
  ['over the page', false],
  ['at the last words', true],
] as const)('the dance %s', (_, atWords) => {
  test.each(LIVES_ON_SCREENS)(
    '%d wide, life %d: fast and slow, to both sides, and never a knot',
    (_width, seed, screen) => {
      const world = dancing(screen, { seed, atWords })
      const { flight, mainAnimal, view } = world
      flight.shift = () => {
        throw new Error('pushed')
      }
      const speeds: number[] = []
      const turned = { left: 0, right: 0 }
      let gone = 0
      let loop = Number.POSITIVE_INFINITY
      let last = flight.heading
      for (let i = 0; i < 40 / TICK; i++) {
        world.tick(TOP)
        speeds.push(flight.speed)
        const turn = turnBetween(last, flight.heading)
        last = flight.heading
        turned[turn < 0 ? 'left' : 'right'] += Math.abs(turn)
        expect(Math.abs(turn)).toBeLessThan(DANCE_TURN * 1.4 * TICK)
        const isIn = mainAnimal.animalBody.spine.some(
          ({ x, y }) =>
            x > 0 &&
            x < view.width &&
            y > view.top &&
            y < view.top + view.height
        )
        gone = isIn ? 0 : gone + TICK
        expect(gone).toBeLessThan(1)
        if (i % 20 === 0)
          loop = Math.min(loop, smallestLoop(mainAnimal.animalBody.spine))
      }
      const fastest = Math.max(...speeds)
      expect(fastest).toBeGreaterThan(Math.max(view.width, view.height) * 0.6)
      expect(Math.min(...speeds)).toBeLessThan(fastest * 0.6)
      expect(Math.min(turned.left, turned.right)).toBeGreaterThan(Math.PI)
      expect(loop).toBeGreaterThan(740 * (mainAnimal.animalBody.unit / 38.5))
    },
    60_000
  )
})

test.each(LIVES_ON_SCREENS)(
  '%d wide, life %d: the last words can be read, though he flies right over them',
  (_width, seed, screen) => {
    const { wide, high } = screen.words

    const world = dancing(screen, { seed, atWords: true })
    const { flight, mainAnimal, lastWords } = world
    const { x, y } = lastWords ?? { x: 0, y: 0 }
    let hidden = 0
    let crossings = 0
    let wasAbove = flight.y < y
    const ticks = 60 / TICK
    for (let i = 0; i < ticks; i++) {
      world.tick(TOP)
      const { spine } = mainAnimal.animalBody
      const half = (k: number) =>
        flight.animalBody.halfAt(k / (SPINE_POINTS - 1))
      const covered = new Set<number>()
      for (const [k, spot] of spine.entries()) {
        if (Math.abs(spot.y - y) > high + half(k)) continue
        const from = Math.floor(((spot.x - half(k) - x) / wide + 1) * 10)
        const to = Math.floor(((spot.x + half(k) - x) / wide + 1) * 10)
        for (let cell = from; cell <= to; cell++) {
          if (cell >= 0 && cell < 20) covered.add(cell)
        }
      }
      if (covered.size > 8) hidden++
      const isAbove = flight.y < y
      if (isAbove !== wasAbove && Math.abs(flight.x - x) < wide) crossings++
      wasAbove = isAbove
    }
    expect(hidden / ticks).toBeLessThan(0.25)
    expect(crossings).toBeGreaterThan(8)
  },
  60_000
)

test.each([
  ['scrolls', (_: World, i: number): number => TOP + i * 4],
  [
    'feeds him',
    (world: World, i: number): number => {
      if (i === 0) world.feed(700, world.view.top + 300)
      return TOP
    },
  ],
] as const)('when the reader %s the dance ends at once, without a jolt', (_, topAt) => {
  const world = dancing(SCREENS[0])
  const { flight } = world
  let { heading, speed } = flight
  for (let i = 0; i < 90; i++) {
    world.tick(topAt(world, i))
    expect(Math.abs(turnBetween(heading, flight.heading))).toBeLessThan(
      DANCE_TURN * 1.4 * TICK
    )
    expect(Math.abs(flight.speed - speed)).toBeLessThan(75)
    ;({ heading, speed } = flight)
  }
  expect(world.activity).toBe('fly')
})

import { describe, expect, test } from 'bun:test'
import {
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
import { DANCE_TURN, type Dance } from './dance'
import { FIGURES, FLIPS, ROUND_AND_ACROSS, spotsOf } from './dance-moves'

const TOP = 40_000
const beast = makeDragonRig()
const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

const LIVES = [2, 5, 11]

/** The screens he dances on, and half the size of the last words there. */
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

/** Length of the smallest loop the body makes with itself, in pixels. */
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

describe('the moves', () => {
  test('on any window a move is no larger than his ground', () => {
    for (const move of [...FLIPS, ...FIGURES, ROUND_AND_ACROSS]) {
      const spots = spotsOf(move)
      const sizeOf = (values: readonly number[]) =>
        Math.max(...values) - Math.min(...values)
      const sides = [
        sizeOf(spots.map(({ x }) => x)),
        sizeOf(spots.map(({ y }) => y)),
      ]
      expect(Math.min(...sides)).toBeLessThan(2)
      expect(Math.max(...sides)).toBeLessThan(3.8)
    }
  })

  test('round the words he ends where he began, so lap follows lap', () => {
    const spots = spotsOf(ROUND_AND_ACROSS)
    const first = spots[0] ?? { x: 0, y: 0 }
    const last = spots.at(-1) ?? first
    expect(Math.hypot(last.x - first.x, last.y - first.y)).toBeLessThan(0.01)
  })

  const dealt = (seed: number, seconds: number) => {
    const world = dancing(SCREENS[0], { seed })
    const names: string[] = []
    for (let i = 0; i < seconds / TICK; i++) {
      world.tick(TOP)
      const { name } = danceOf(world)
      if (name !== names.at(-1)) names.push(name)
    }
    return names
  }

  test.each([
    4, 5,
  ])('life %d: a flip and a figure by turns, and every move', (seed) => {
    const flips = FLIPS.map(({ name }) => name)
    const names = dealt(seed, 40)
    expect(new Set(names).size).toBe(FLIPS.length + FIGURES.length)
    for (const [i, name] of names.slice(1).entries()) {
      expect(flips.includes(name)).toBe(!flips.includes(names[i] ?? ''))
    }
  })

  test('no life is like another', () => {
    expect(dealt(4, 12)).not.toEqual(dealt(5, 12))
  })
})

describe.each([
  ['a computer', COMPUTER],
  ['a phone', PHONE],
] as const)('what a reader sees on %s', (_name, screen) => {
  test.each([
    4, 9, 13,
  ])('life %d: at rest a move follows a move, and he flips over', (seed) => {
    const show = watchRest(screen, seed)
    expect(show.fewestMoves).toBeGreaterThanOrEqual(3)
    expect(show.fewestFlips).toBeGreaterThanOrEqual(3)
    expect(show.lengthsPerSecond).toBeGreaterThan(0.42)
    expect(show.cruisingShare).toBeLessThan(0.12)
  }, 60_000)

  test.each([
    4, 9, 13,
  ])('life %d: at the last words fast laps, and across them again and again', (seed) => {
    const show = watchWords(screen, seed)
    expect(show.secondsPerLap).toBeGreaterThan(1.3)
    expect(show.secondsPerLap).toBeLessThan(2.3)
    expect(show.fewestLaps).toBeGreaterThanOrEqual(2)
    expect(show.fewestCrossings).toBeGreaterThanOrEqual(4)
    expect(show.longestWaitSeconds).toBeLessThan(4)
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
        expect(Math.abs(turn)).toBeLessThan(DANCE_TURN * 1.35 * TICK)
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
      expect(Math.min(...speeds)).toBeGreaterThan(130)
      if (!atWords) {
        expect(Math.min(...speeds)).toBeLessThan(fastest * 0.6)
      }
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
      /** Shares of the words with some of him over them, left to right. */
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
      DANCE_TURN * 1.35 * TICK
    )
    expect(Math.abs(flight.speed - speed)).toBeLessThan(75)
    ;({ heading, speed } = flight)
  }
  expect(world.activity).toBe('fly')
})

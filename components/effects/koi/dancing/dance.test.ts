import { describe, expect, test } from 'bun:test'
import { SPINE_POINTS } from '@/components/effects/koi/body/animal-body'
import { crosses } from '@/components/effects/koi/eating/food-planner'
import { makeDragonRig } from '@/components/effects/koi/falling/fall-scene'
import { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import { FASTEST_TURN } from '@/components/effects/koi/motion/flight-motion'

import { TICK } from '@/components/effects/koi/shared/clock'
import {
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import { makeDice } from '@/components/effects/koi/shared/random'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { World } from '@/components/effects/koi/world/world'
import { Dance } from './dance'
import { FINALE, SHOW } from './dance-moves'

const TOP = 40_000
const beast = makeDragonRig()
const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

/** The screens he dances on, and half the size of the last words there. */
const SCREENS = [
  { width: 1440, height: 810, words: { wide: 478, high: 60 } },
  { width: 360, height: 780, words: { wide: 152, high: 20 } },
] as const
type Screen = (typeof SCREENS)[number]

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

describe('the moves', () => {
  test('every figure stays on its ground, on any window', () => {
    for (const long of [1, 1.78, 2.17]) {
      for (const { spots } of [...SHOW, ...FINALE]) {
        for (const [along, across] of spots(long)) {
          expect(Math.abs(along)).toBeLessThan(long + 0.45)
          expect(Math.abs(across)).toBeLessThan(1)
        }
      }
    }
  })

  test('they are dealt anew every round, and never twice in a row', () => {
    const dealt = (seed: number) => {
      const dance = new Dance(makeDice(seed))
      const view = { width: 1440, height: 810, top: 0 }
      const floor = {
        view,
        emptySpace: new EmptySpace(),
        lastWords: null,
        people: null,
        cruise: 330,
      }
      const names: string[] = []
      const dancer = { x: 700, y: 400, heading: 0, turnSpeed: 0, speed: 330 }
      for (let i = 0; i < SHOW.length * 4; i++) {
        dance.stop()
        dance.next(TICK, { ...dancer, radius: 130 }, floor)
        names.push(dance.name)
      }
      return names
    }
    const names = dealt(4)
    expect(new Set(names).size).toBe(SHOW.length)
    expect(names.some((name, i) => name === names[i - 1])).toBe(false)
    const round = (i: number) => names.slice(i, i + SHOW.length).join()
    expect(round(0)).not.toBe(round(SHOW.length))
    expect(dealt(4)).toEqual(names)
    expect(dealt(5)).not.toEqual(names)
  })
})

describe.each([
  ['over the page', false],
  ['at the last words', true],
] as const)('the dance %s', (_, atWords) => {
  test.each(SCREENS.map((screen) => [screen.width, screen] as const))(
    '%d wide: fast and slow, to both sides, and never a knot',
    (_width, screen) => {
      for (const seed of [2, 5, 11]) {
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
          expect(Math.abs(turn)).toBeLessThan(FASTEST_TURN * TICK + 1e-6)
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
        /** He crosses the window in two seconds, and he never stops. */
        expect(fastest).toBeGreaterThan(Math.max(view.width, view.height) * 0.6)
        expect(Math.min(...speeds)).toBeGreaterThan(130)
        expect(Math.min(...speeds)).toBeLessThan(fastest * 0.5)
        expect(Math.min(turned.left, turned.right)).toBeGreaterThan(Math.PI)
        expect(loop).toBeGreaterThan(740 * (mainAnimal.animalBody.unit / 38.5))
      }
    },
    60_000
  )
})

test.each(SCREENS.map((screen) => [screen.width, screen] as const))(
  '%d wide, the last words can be read, though he flies right over them',
  (_width, screen) => {
    const { wide, high } = screen.words
    for (const seed of [2, 5, 11]) {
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
    }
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
      FASTEST_TURN * TICK + 1e-6
    )
    expect(Math.abs(flight.speed - speed)).toBeLessThan(40)
    ;({ heading, speed } = flight)
  }
  expect(world.activity).toBe('fly')
})

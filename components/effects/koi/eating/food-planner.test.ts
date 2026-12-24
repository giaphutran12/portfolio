import { describe, expect, test } from 'bun:test'
import { isDancing } from '@/components/effects/koi/behaviour-lock/dance-show'
import { TICK } from '@/components/effects/koi/shared/clock'
import {
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { World } from '@/components/effects/koi/world/world'
import { crosses } from './food-planner'

const SCREEN = { width: 1440, height: 900 }
const SPAN = { start: 9940, travel: 7200 }
const TOP = SPAN.start + SPAN.travel + 2000
const MINUTE = 60 / TICK
const DEGREES = 180 / Math.PI

const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function flying(seed: number) {
  const world = new World({ ...SCREEN, top: TOP }, quiet, { seed })
  world.river.lay({
    width: SCREEN.width,
    height: 28_000,
    fall: { top: SPAN.start, bottom: SPAN.start + SCREEN.height },
  })
  world.fallScene.planCamera(SCREEN.width, SCREEN.height)
  world.fallStretch = SPAN
  world.floor = 28_450 - SPAN.travel
  world.start(TOP)
  for (let i = 0; i < 4 / TICK; i++) world.tick(TOP)
  return world
}

/** Length of the smallest loop the body makes with itself, in pixels. */
function smallestRing(line: readonly Point[]): number {
  const spots = line.filter((_, i) => i % 3 === 0)
  let least = Number.POSITIVE_INFINITY
  for (let i = 1; i < spots.length; i++) {
    const a = spots[i - 1]
    const b = spots[i]
    let far = 0
    for (let k = i + 1; k < spots.length; k++) {
      const c = spots[k - 1]
      const d = spots[k]
      if (!(a && b && c && d)) continue
      far += Math.hypot(d.x - c.x, d.y - c.y)
      if (k > i + 1 && crosses(a, b, c, d)) least = Math.min(least, far)
    }
  }
  return least
}

type Drops = (world: World, tick: number) => Point | null

const beside = ({ flight }: World, degrees: number, far: number): Point => {
  const way = flight.heading + degrees / DEGREES
  return {
    x: flight.x + Math.cos(way) * far,
    y: flight.y + Math.sin(way) * far,
  }
}

/** Feeds for a minute, and writes down how it went about it. */
function minuteOf(seed: number, drops: Drops) {
  const world = flying(seed)
  const { flight, mainAnimal, view } = world
  const { animalBody } = mainAnimal
  const seen = { turning: 0, ring: Number.POSITIVE_INFINITY, flip: 0, fed: 0 }
  let turned = 0
  let low = 0
  let high = 0
  let { heading } = flight
  let { bites } = world
  let ahead = [...animalBody.head.frame.ahead]
  for (let tick = 0; tick < MINUTE; tick++) {
    const drop = drops(world, tick)
    if (drop) {
      seen.fed += 1
      world.feed(
        Math.max(60, Math.min(view.width - 60, drop.x)),
        Math.max(view.top + 80, Math.min(view.top + view.height - 80, drop.y))
      )
    }
    world.tick(TOP)
    turned += turnBetween(heading, flight.heading)
    heading = flight.heading
    const bottom = view.top + view.height + 60
    const isHungry = world.foodPieces.some(
      ({ isEaten, y }) => !isEaten && y < bottom
    )
    if (world.bites !== bites || !isHungry || isDancing(world)) {
      bites = world.bites
      low = turned
      high = turned
    }
    low = Math.min(low, turned)
    high = Math.max(high, turned)
    seen.turning = Math.max(seen.turning, (high - low) * DEGREES)
    const now = [...animalBody.head.frame.ahead]
    const same = now.reduce((sum, v, i) => sum + v * (ahead[i] ?? 0), 0)
    /** What he holds in his teeth he shakes, faster than he ever turns. */
    const calm = world.meal.mouthfuls.length > 0 ? 0.6 : 1
    if (!(world.takeJump() || isDancing(world))) {
      seen.flip = Math.max(
        seen.flip,
        Math.acos(Math.min(1, same)) * DEGREES * calm
      )
    }
    ahead = now
    if (isHungry && tick % 6 === 0) {
      seen.ring = Math.min(seen.ring, smallestRing(animalBody.spine))
    }
  }
  const inside = animalBody.spine.filter(
    ({ x, y }) =>
      x > 0 && x < view.width && y > view.top && y < view.top + view.height
  )
  return {
    ...seen,
    world,
    share: inside.length / animalBody.spine.length,
  }
}

describe('a minute of feeding', () => {
  let spot: Point = { x: 0, y: 0 }
  const cases: readonly (readonly [string, number, Drops])[] = [
    [
      'ten quick clicks at one spot inside its turning circle',
      9,
      (world, tick) => {
        if (tick === 0) spot = beside(world, 90, 110)
        return tick < 100 && tick % 10 === 0 ? spot : null
      },
    ],
    [
      'clicks on its own body',
      3,
      ({ mainAnimal }, tick) =>
        tick < 960 && tick % 240 === 0
          ? { ...(mainAnimal.animalBody.spine[60] as Point) }
          : null,
    ],
    [
      'one click right behind its head',
      1,
      (world, tick) => (tick === 0 ? beside(world, 180, 70) : null),
    ],
    [
      'clicks at one spot all the time',
      30,
      (_, tick) => (tick % 90 === 0 ? { x: 720, y: TOP - 7200 + 450 } : null),
    ],
    [
      'seven pieces all over the window',
      6,
      (_, tick) =>
        tick < 140 && tick % 20 === 0
          ? {
              x: 120 + ((tick * 19.85) % 1200),
              y: TOP - 7200 + 100 + ((tick * 13.15) % 700),
            }
          : null,
    ],
  ]

  for (const [name, least, drops] of cases) {
    test.each([4, 9, 13])(`${name}, life %d`, (seed) => {
      const { world, turning, ring, flip, share } = minuteOf(seed, drops)
      expect(world.bites).toBeGreaterThanOrEqual(least)
      /** After a straight stretch, or a trip outside, he may turn anew. */
      expect(turning).toBeLessThan(300)
      expect(ring).toBeGreaterThan(740)
      /** The most is when he throws his head back to bite in a turn. */
      expect(flip).toBeLessThan(6.6)
      expect(world.activity).toBe('fly')
      expect(share).toBeGreaterThan(0.05)
      expect(Number.isFinite(world.flight.x + world.flight.heading)).toBe(true)
    })
  }

  test('food the reader has left behind is let go', () => {
    const world = flying(4)
    const { flight, view } = world
    world.feed(700, view.top + 120)
    let top = TOP
    for (let i = 0; i < 6 / TICK; i++) {
      top += 5
      world.tick(top)
    }
    for (let i = 0; i < 2 / TICK; i++) world.tick(top)
    expect(flight.y).toBeGreaterThan(view.top - 300)
    expect(world.activity).toBe('fly')
  })
})

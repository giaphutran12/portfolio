import { describe, expect, test } from 'bun:test'
import { crosses } from '@/components/effects/koi/behaviour-lock/smallest-ring'
import {
  type AnimalBody,
  JAW_SHUTS,
} from '@/components/effects/koi/body/animal-body'
import { GAPE } from '@/components/effects/koi/eating/chewing'
import { makeDragonRig } from '@/components/effects/koi/falling/fall-scene'
import { TICK } from '@/components/effects/koi/shared/clock'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { CRUISE } from '@/components/effects/koi/world/pilot'
import { World } from '@/components/effects/koi/world/world'

const SCREENS = [
  ['computer', { width: 1440, height: 810 }],
  ['phone', { width: 360, height: 780 }],
] as const
type Screen = (typeof SCREENS)[number][1]
const LIVES = [4, 9, 13]
const PLACES = [
  [0.25, 0.3],
  [0.75, 0.6],
  [0.5, 0.5],
  [0.15, 0.75],
  [0.85, 0.25],
] as const
const FALL = { start: 9940, travel: 7200 }
const IN_THE_WATER = 1200
const IN_THE_AIR = FALL.start + FALL.travel + 2000
const DEGREES = 180 / Math.PI
const HEAD_UNITS = 2.6
const beast = makeDragonRig()

const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function resting(screen: Screen, seed: number, scroll: number) {
  const world = new World({ ...screen, top: scroll }, quiet, {
    seed,
    most: 0,
    beast,
  })
  world.river.lay({
    width: screen.width,
    height: 28_000,
    fall: { top: FALL.start, bottom: FALL.start + screen.height },
  })
  world.fallScene.planCamera(screen.width, screen.height)
  world.fallStretch = FALL
  world.start(scroll)
  run(world, 5, scroll)
  return world
}

function run(world: World, seconds: number, scroll: number) {
  for (let time = 0; time < seconds; time += TICK) world.tick(scroll)
}

function feedAt(world: World, [across, down]: readonly [number, number]) {
  const { width, height, top } = world.view
  world.feed(width * across, top + height * down)
}

/** Where he passes over himself: the gap in depth, 1 where the two just touch. */
function smallestGapOverItself(body: AnimalBody): number {
  const { spine } = body
  const last = spine.length - 1
  let least = Number.POSITIVE_INFINITY
  for (let i = 4; i <= last; i += 4) {
    for (let k = i + 8; k <= last; k += 4) {
      const [a, b, c, d] = [spine[i - 4], spine[i], spine[k - 4], spine[k]]
      if (!(a && b && c && d && crosses(a, b, c, d))) continue
      least = Math.min(
        least,
        Math.abs(a.z - c.z) / (body.halfAt(i / last) + body.halfAt(k / last))
      )
    }
  }
  return least
}

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

function huntOnePearl(
  screen: Screen,
  seed: number,
  place: (typeof PLACES)[number]
) {
  const world = resting(screen, seed, IN_THE_AIR)
  const { flight, mainAnimal } = world
  const cruising = CRUISE * Math.max(0.7, world.fit)
  feedAt(world, place)
  const seen = { seconds: 0, upper: 0, between: 0, secondsWide: 0 }
  let rushing = 0
  while (world.bites === 0 && seen.seconds < 15) {
    world.tick(IN_THE_AIR)
    seen.seconds += TICK
    rushing = flight.speed
    const between = mainAnimal.animalBody.head.jaw * JAW_SHUTS * DEGREES
    seen.upper = Math.max(seen.upper, flight.upperJawLift * DEGREES)
    seen.between = Math.max(seen.between, between)
    if (between > 25) seen.secondsWide += TICK
  }
  return { ...seen, faster: rushing / cruising }
}

describe.each(SCREENS)('one pearl on a %s', (_, screen) => {
  test.each(
    LIVES
  )('he rushes at it, jaws wide, and has it in a second or so, life %d', (seed) => {
    const hunts = PLACES.map((place) => huntOnePearl(screen, seed, place))
    const seconds = hunts.map((hunt) => hunt.seconds)
    expect(average(seconds)).toBeLessThan(1.5)
    expect(Math.max(...seconds)).toBeLessThan(2.5)
    expect(average(hunts.map(({ faster }) => faster))).toBeGreaterThan(1.2)
    expect(average(hunts.map(({ upper }) => upper))).toBeGreaterThan(25)
    expect(average(hunts.map(({ between }) => between))).toBeGreaterThan(50)
    expect(
      average(hunts.map(({ secondsWide }) => secondsWide))
    ).toBeGreaterThan(0.4)
  })
})

describe.each(
  SCREENS
)('food in the middle of his dance on a %s', (_, screen) => {
  test.each(
    LIVES.flatMap((seed) => [
      [seed, 0],
      [seed, 5],
    ])
  )('calls him at once, life %d, from moment %d on', (seed = 0, first = 0) => {
    const seconds = Array.from({ length: 5 }, (_, i) => {
      const world = resting(screen, seed, IN_THE_AIR)
      run(world, (first + i) * 0.9, IN_THE_AIR)
      feedAt(world, PLACES[i % PLACES.length] ?? PLACES[0])
      let waited = 0
      let jaw = 0
      for (; world.bites === 0 && waited < 9; waited += TICK) {
        jaw = world.mainAnimal.animalBody.head.jaw
        world.tick(IN_THE_AIR)
      }
      expect(jaw).toBeGreaterThan(GAPE * 0.6)
      return waited
    }).toSorted((a, b) => a - b)
    expect(seconds[2]).toBeLessThan(1.9)
    expect(seconds[4]).toBeLessThan(3)
  })
})

describe.each([
  [...SCREENS[0], 1.3],
  [...SCREENS[1], 1.7],
] as const)('a pearl every second and a half on a %s', (_, screen, longest) => {
  test.each(
    LIVES
  )('food in the window calls his head in at once, life %d', (seed) => {
    const world = resting(screen, seed, IN_THE_AIR)
    const { flight, view, mainAnimal } = world
    let secondsOut = 0
    let longestOut = 0
    for (let tick = 0; tick < 24 / TICK; tick++) {
      if (tick % 90 === 0) feedAt(world, PLACES[(tick / 90) % 5] ?? PLACES[0])
      world.tick(IN_THE_AIR)
      const { x, y } = flight.jawTips
      const isInside =
        x > 0 &&
        x < view.width &&
        y > view.top + 60 &&
        y < view.top + view.height
      const isWaiting = world.foodPieces.some(({ isEaten }) => !isEaten)
      secondsOut = isWaiting && !isInside ? secondsOut + TICK : 0
      longestOut = Math.max(longestOut, secondsOut)
      if (tick % 6 === 0)
        expect(smallestGapOverItself(mainAnimal.animalBody)).toBeGreaterThan(1)
    }
    expect(longestOut).toBeLessThan(longest)
  })
})

describe.each(SCREENS)('five pearls on a %s', (_, screen) => {
  test.each(LIVES)('five hops, and a feast after the last, life %d', (seed) => {
    const world = resting(screen, seed, IN_THE_AIR)
    const { flight, mainAnimal } = world
    const { chewing } = flight
    for (let i = 0; i < 5; i++) feedAt(world, [0.5, 0.5])
    const hops: number[] = []
    let high = 0
    let feast = 0
    for (let time = 0; time < 30 && hops.length < 5; time += TICK) {
      const { eaten } = chewing
      world.tick(IN_THE_AIR)
      const headPx = mainAnimal.animalBody.head.frame.unit * HEAD_UNITS
      high = Math.max(high, Math.abs(chewing.leapPx) / headPx)
      if (hops.length === 4) feast += TICK
      if (chewing.eaten === eaten) continue
      hops.push(high)
      high = 0
    }
    expect(hops).toHaveLength(5)
    expect(Math.min(...hops)).toBeGreaterThan(0.55)
    expect(hops[4]).toBeGreaterThan(Math.max(...hops.slice(0, 4)) * 1.4)
    expect(feast).toBeGreaterThan(2.4)
  })

  test.each([
    [4, 0],
    [9, 2],
    [13, 0],
  ])('hops over his own body, never through it, life %d', (seed, first) => {
    const world = resting(screen, seed, IN_THE_AIR)
    for (let i = 0; i < 5; i++)
      feedAt(world, PLACES[(first + i) % 5] ?? PLACES[0])
    for (let tick = 0; tick < 9 / TICK; tick++) {
      world.tick(IN_THE_AIR)
      if (tick % 3 === 0)
        expect(
          smallestGapOverItself(world.mainAnimal.animalBody)
        ).toBeGreaterThan(1)
    }
  })
})

describe.each(SCREENS)('a koi that is fed on a %s', (_, screen) => {
  test.each(
    LIVES
  )('gets bigger with every grain, and stops at the cap, life %d', (seed) => {
    const world = resting(screen, seed, IN_THE_WATER)
    const { mainAnimal } = world
    const hungry = mainAnimal.length
    const after: number[] = []
    for (let bite = 0; bite < 14; bite++) {
      feedAt(world, PLACES[bite % PLACES.length] ?? PLACES[0])
      const { bites } = world
      for (let time = 0; world.bites === bites && time < 10; time += TICK)
        world.tick(IN_THE_WATER)
      expect(world.bites).toBe(bites + 1)
      run(world, 1.2, IN_THE_WATER)
      after.push(mainAnimal.length / hungry)
    }
    expect(after[0]).toBeGreaterThan(1.12)
    expect(after[4]).toBeGreaterThan(1.4)
    expect(after[13]).toBeLessThanOrEqual(1.6)
    expect(mainAnimal.length).toBeLessThan(
      Math.min(screen.height * 0.75, screen.width * 0.75)
    )
  })
})

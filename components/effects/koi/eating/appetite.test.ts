import { describe, expect, test } from 'bun:test'
import { TICK } from '@/components/effects/koi/shared/clock'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { World } from '@/components/effects/koi/world/world'
import { Appetite, FULL_SIZE } from './appetite'

const LAPTOP = { width: 1440, height: 810 }
const PHONE = { width: 360, height: 780 }
const SPAN = { start: 9940, travel: 7200 }
const inScene = (at: number) => SPAN.start + at * SPAN.travel

const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function worldAt(top: number, screen = LAPTOP) {
  const world = new World({ ...screen, top }, quiet, { seed: 4 })
  world.river.lay({
    width: screen.width,
    height: 28_000,
    fall: { top: SPAN.start, bottom: SPAN.start + screen.height },
  })
  world.fallScene.planCamera(screen.width, screen.height)
  world.fallStretch = SPAN
  world.start(top)
  return world
}

function run(world: World, seconds: number, topAt: (time: number) => number) {
  for (let time = 0; time < seconds; time += TICK) world.tick(topAt(time))
}

const headOf = ({ mainAnimal }: World) => mainAnimal.animalBody.head.frame.unit

describe('what he eats makes him bigger', () => {
  test('every bite counts: he swells with the gulp, and settles a little smaller', () => {
    const appetite = new Appetite()
    let last = 1
    for (let bite = 1; bite <= 4; bite++) {
      appetite.take(1)
      let swollen = 0
      for (let time = 0; time < 1; time += TICK) {
        appetite.digest(TICK)
        swollen = Math.max(swollen, appetite.size)
      }
      expect(appetite.size).toBeGreaterThan(last + 0.045)
      expect(swollen - appetite.size).toBeGreaterThan(
        (appetite.size - last) * 0.15
      )
      last = appetite.size
    }
  })

  test('never past the cap', () => {
    const appetite = new Appetite()
    let last = 1
    for (let tick = 0; tick < 600; tick++) {
      if (tick % 5 === 0) appetite.take(3)
      appetite.digest(TICK)
      expect(appetite.size).toBeLessThanOrEqual(FULL_SIZE)
      expect(Math.abs(appetite.size / last - 1)).toBeLessThan(0.06)
      last = appetite.size
    }
    expect(last).toBeCloseTo(FULL_SIZE, 3)
  })

  test('the koi grows by a grain, and the small koi do not make it grow', () => {
    const world = worldAt(0)
    run(world, 2, () => 0)
    const before = headOf(world)
    const [small] = world.others
    expect(small).toBeDefined()
    if (small) world.meal.taken(small, small.nose)
    run(world, 1, () => 0)
    expect(headOf(world)).toBeCloseTo(before, 3)
    world.meal.fed(world.mainAnimal, world.mainAnimal.nose)
    run(world, 1, () => 0)
    expect(headOf(world) / before).toBeCloseTo(1.15, 1)
  })

  test('the dragon grows by a pearl', () => {
    const top = inScene(1) + 2000
    const world = worldAt(top)
    run(world, 4, () => top)
    const before = headOf(world)
    const { x, y } = world.flight.betweenJaws
    world.feed(x, y)
    run(world, 10, () => top)
    expect(world.bites).toBe(1)
    expect(headOf(world) / before).toBeCloseTo(1.15, 1)
  })

  test.each([
    ['laptop', LAPTOP],
    ['phone', PHONE],
  ])('he keeps it from the water into the air, with no jump, on a %s', (_, screen) => {
    const from = SPAN.start - 1500
    const [hungry, fed] = [worldAt(from, screen), worldAt(from, screen)]
    fed.meal.appetite.take(20)
    run(fed, 1, () => from)
    run(hungry, 1, () => from)
    expect(headOf(fed) / headOf(hungry)).toBeCloseTo(FULL_SIZE, 1)
    let size = headOf(fed)
    let worst = 0
    for (let time = 0; time < 28; time += TICK) {
      const top = from + Math.min(time * 420, 11_000)
      fed.tick(top)
      hungry.tick(top)
      const now = headOf(fed)
      if (!fed.takeJump()) worst = Math.max(worst, Math.abs(now / size - 1))
      size = now
      if (
        hungry.activity === 'scene' &&
        hungry.storyProgress > 0.9 &&
        hungry.storyProgress < 0.93
      ) {
        expect(now / headOf(hungry)).toBeCloseTo(1, 6)
      }
    }
    expect(fed.activity).toBe('fly')
    expect(worst).toBeLessThan(0.05)
    const { animalBody } = fed.mainAnimal
    expect(
      animalBody.halfAt(0.3) / hungry.mainAnimal.animalBody.halfAt(0.3)
    ).toBeCloseTo(FULL_SIZE, 1)
  })
})

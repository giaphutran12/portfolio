import { describe, expect, test } from 'bun:test'
import type { LoaderKoi } from '@/components/effects/koi/page-parts/loader-koi'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, type Point } from '@/components/effects/koi/shared/numbers'

import { FITS, LONG } from '@/components/layout/opening/ring'
import { World } from './world'

const UP = -Math.PI / 2
const TOP = 500
const SCREENS = [
  { width: 1440, height: 810 },
  { width: 360, height: 780 },
]

const longOn = (width: number) =>
  LONG * clamp(width / FITS.width, FITS.least, FITS.most)

function pondOn(screen: { width: number; height: number }) {
  const nothing = () => undefined
  const world = new World(
    { ...screen, top: TOP },
    { splash: nothing, ring: nothing, streak: nothing },
    { seed: 4, most: 0 }
  )
  world.river.lay({ ...screen, height: 9000, fall: null })
  world.fallScene.planCamera(screen.width, screen.height)
  world.start(TOP)
  return world
}

/** Straight up, with its nose at a spot of the window. */
function koiAt({ x, y }: Point, long: number, speed: number): LoaderKoi {
  const spine = Array.from({ length: 25 }, (_, i) => ({
    x,
    y: y + (long * i) / 24,
  }))
  return { spine, speed, isAwaited: true }
}

describe.each(
  SCREENS
)('the koi of the loading screen on $width px', (screen) => {
  const long = longOn(screen.width)
  const nose = { x: screen.width * 0.65, y: screen.height * 0.35 }

  test('is as long as the real one', () => {
    expect(pondOn(screen).mainAnimal.length).toBeCloseTo(long, 1)
  })

  test('has the real one exactly under it', () => {
    const world = pondOn(screen)
    world.arrival.guide = () => koiAt(nose, long, 300)
    world.tick(TOP)
    expect(world.mainAnimal.nose.x).toBeCloseTo(nose.x, 1)
    expect(world.mainAnimal.nose.y).toBeCloseTo(nose.y + TOP, 1)
    expect(world.mainAnimal.bearing).toBeCloseTo(UP, 2)
  })

  test('hands over without a jump or a turn', () => {
    const world = pondOn(screen)
    let koi: LoaderKoi | null = koiAt(nose, long, long * 0.6)
    world.arrival.guide = () => koi
    world.tick(TOP)
    koi = null
    let before = world.mainAnimal.nose
    for (let time = 0; time < 1.5; time += TICK) {
      world.tick(TOP)
      const now = world.mainAnimal.nose
      expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThan(
        long * 0.03
      )
      expect(Math.abs(world.mainAnimal.heading - UP)).toBeLessThan(0.5)
      before = now
    }
    expect(before.y).toBeGreaterThan(TOP)
  })

  test('comes in from below when it has swum off the top', () => {
    const world = pondOn(screen)
    let koi: LoaderKoi | null = koiAt({ x: nose.x, y: -long * 2 }, long, 900)
    world.arrival.guide = () => koi
    world.tick(TOP)
    koi = null
    world.tick(TOP)
    expect(world.mainAnimal.nose.y).toBeGreaterThan(TOP + screen.height * 0.9)
  })
})

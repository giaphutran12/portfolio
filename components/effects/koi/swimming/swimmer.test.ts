import { describe, expect, test } from 'bun:test'
import {
  COMPUTER,
  climbingVisitAt,
  PHONE,
} from '@/components/effects/koi/behaviour-lock/page'
import { TICK } from '@/components/effects/koi/shared/clock'

const FAR_BELOW_THE_FALL_PX = 33_000
const DOWN = Math.PI / 2
const DEGREES = 180 / Math.PI

describe.each([
  ['computer', COMPUTER],
  ['phone', PHONE],
] as const)('the page climbs past a koi on a %s', (_, screen) => {
  test.each([
    ['right', 0.97, 600],
    ['right', 0.97, 3000],
    ['left', 0.03, 3000],
  ] as const)('head down at the %s border it turns against the water by itself, %#', (_side, across, pxPerSecond) => {
    const { world } = climbingVisitAt(screen, FAR_BELOW_THE_FALL_PX)
    for (let time = 0; time < 2; time += TICK) world.tick(FAR_BELOW_THE_FALL_PX)
    const { mainAnimal, view } = world
    const middle = view.top + screen.height * 0.55
    mainAnimal.place(
      across * screen.width,
      middle,
      DOWN,
      mainAnimal.length * 0.6,
      { x: 0, y: 25 }
    )
    let secondsNotUpstream = 0
    let secondsOverTheBorder = 0
    for (let time = 0; time < 2.2; time += TICK) {
      world.tick(FAR_BELOW_THE_FALL_PX - time * pxPerSecond)
      const neck = mainAnimal.swimmingBody.at(
        mainAnimal.skull * mainAnimal.length
      )
      const isUpstream = Math.sin(mainAnimal.heading) < -0.3
      if (!isUpstream) secondsNotUpstream = time
      const isInside = [neck.x, mainAnimal.nose.x].every(
        (x) => x > 0 && x < screen.width
      )
      if (!isInside) secondsOverTheBorder = time
    }
    expect(secondsNotUpstream).toBeLessThan(1.4)
    expect(secondsOverTheBorder).toBeLessThan(1)
    expect(mainAnimal.heading * DEGREES).not.toBeNaN()
  })
})

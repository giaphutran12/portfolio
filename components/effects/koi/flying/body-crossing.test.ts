import { describe, expect, test } from 'bun:test'
import {
  type AnimalBody,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import { makeDragonRig } from '@/components/effects/koi/falling/fall-scene'
import { TICK } from '@/components/effects/koi/shared/clock'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { World } from '@/components/effects/koi/world/world'

const SPAN = { start: 9940, travel: 7200 }
const FAR = SPAN.start + SPAN.travel + 5000
const beast = makeDragonRig()
const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

/** How deep two pieces of the body stand in each other: 1 is all the way. */
function worstBite(figure: AnimalBody): number {
  let worst = 0
  const { spine } = figure
  for (let i = 0; i < SPINE_POINTS; i += 2) {
    const a = spine[i]
    const wideA = figure.halfAt(i / (SPINE_POINTS - 1))
    let far = 0
    for (let j = i + 1; j < SPINE_POINTS; j++) {
      const from = spine[j - 1]
      const b = spine[j]
      if (!(a && b && from)) continue
      far += Math.hypot(b.x - from.x, b.y - from.y)
      const both = wideA + figure.halfAt(j / (SPINE_POINTS - 1))
      if (far < both * 4) continue
      const apart = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      worst = Math.max(worst, 1 - apart / both)
    }
  }
  return worst
}

function fliesFor(seconds: number, screen: { width: number; height: number }) {
  const seen = { bites: 0, worst: 0, frames: 0, high: 0 }
  for (const seed of [2, 4, 7]) {
    const world = new World({ ...screen, top: FAR }, quiet, { seed, beast })
    world.river.lay({
      width: screen.width,
      height: 60_000,
      fall: { top: SPAN.start, bottom: SPAN.start + screen.height },
    })
    world.fallScene.planCamera(screen.width, screen.height)
    world.fallStretch = SPAN
    world.start(FAR)
    for (let time = 0; time < seconds; time += TICK) {
      world.tick(FAR)
      if (time < 3) continue
      const { animalBody } = world.mainAnimal
      const bite = worstBite(animalBody)
      seen.frames++
      if (bite > 0.15) seen.bites++
      seen.worst = Math.max(seen.worst, bite)
      for (const { z } of animalBody.spine) seen.high = Math.max(seen.high, z)
    }
  }
  return seen
}

describe('the dragon does not fly through itself', () => {
  test('nor does one loop of the coil cut into another', () => {
    const [width, height] = [1440, 810]
    const top = SPAN.start - 200
    const world = new World({ width, height, top }, quiet, { seed: 4, beast })
    world.river.lay({
      width,
      height: 60_000,
      fall: { top: SPAN.start, bottom: SPAN.start + height },
    })
    world.fallScene.planCamera(width, height)
    world.fallStretch = SPAN
    world.start(top)
    for (let step = 0; step <= 60; step++) {
      const scroll = SPAN.start + SPAN.travel * (step / 60) * 0.999
      for (let i = 0; i < 20; i++) world.tick(scroll)
      expect(worstBite(world.mainAnimal.animalBody)).toBeLessThan(0.05)
    }
  }, 60_000)

  for (const [name, screen] of [
    ['a computer', { width: 1440, height: 900 }],
    ['a phone', { width: 360, height: 780 }],
  ] as const) {
    test(`on ${name} it rolls over its own body`, () => {
      const { bites, high } = fliesFor(40, screen)
      expect(bites).toBe(0)
      expect(high).toBeLessThan(1500)
    }, 60_000)
  }
})

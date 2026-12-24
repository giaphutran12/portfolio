import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { Words } from '@/components/effects/koi/page-parts/word-pictures'
import { TICK } from '@/components/effects/koi/shared/clock'
import type { Film } from '@/components/effects/koi/water/film-pictures'
import { Pond } from '@/components/effects/koi/water/pond'
import {
  alongBody,
  calmFor,
  flanksOf,
} from '@/components/effects/koi/water/touched-areas'

import { fakeCard } from './fake-card'
import {
  BELOW_THE_FALL_PX,
  COMPUTER,
  FALL_START_PX,
  PHONE,
  type Screen,
  type Visit,
  visitAt,
} from './page'

const real = globalThis.HTMLImageElement

beforeAll(() => {
  Object.assign(globalThis, { HTMLImageElement: class {} })
})

afterAll(() => {
  Object.assign(globalThis, { HTMLImageElement: real })
})

const film = (screen: Screen, playedSeconds: number): Film => ({
  left: 30,
  top: screen.height * 0.4,
  width: screen.width * 0.6,
  height: screen.height * 0.3,
  corner: 14,
  lean: [0.3, 0.6],
  media: {
    readyState: 4,
    videoWidth: 1280,
    videoHeight: 720,
    currentTime: playedSeconds,
  } as HTMLVideoElement,
  buttons: [{ left: 40, top: 50, width: 60, height: 20, corner: 10 }],
})

const block = (fontSize: number) =>
  ({ texture: {}, fontSize, density: 3 }) as Words

function openPond({ world }: Visit, screen: Screen) {
  const { card, takeNotes } = fakeCard()
  const pond = new Pond(card, world.river)
  pond.resize({ width: screen.width, height: screen.height, ratio: 1.5 })
  Object.assign(world.waterEffects, {
    splash: pond.water.splash.bind(pond.water),
    streak: pond.water.streak.bind(pond.water),
  })
  return { pond, takeNotes }
}

function watch(screen: Screen, from: number, pxPerTick: number) {
  const visit = visitAt(screen, from)
  const { world } = visit
  const { pond, takeNotes } = openPond(visit, screen)
  const { width, height } = screen
  const shown = film(screen, 1)
  const parts: string[][] = []
  for (let tick = 1; tick <= 120; tick++) {
    world.tick(from + tick * pxPerTick)
    const { top } = world.view
    const { mainAnimal, others } = world
    const figures = [mainAnimal, ...others].map((one) => one.animalBody)
    if (tick === 40) world.feed(width * 0.4, top + height * 0.6)
    pond.water.step(TICK, { size: [width, height], top }, world.carried)
    const hasJumped = world.takeJump()
    pond.record(figures, hasJumped, world.food)
    pond.stir(
      figures.flatMap((figure) => flanksOf(figure, world.clock)),
      [[width * 0.5, top + 90, 7, 0.42]],
      { top, shift: pxPerTick, current: 12 }
    )
    const isFlying = world.isFlying
    pond.draw(figures, {
      top,
      fall: isFlying
        ? null
        : {
            shot: world.fallScene.shotAt(world.storyProgress),
            origin: [width / 2, top + height / 2],
            roof: top - 200,
            dry: 0.1,
          },
      isFlying,
      river: 0.7,
      share: 0.4,
      ahead: 3,
      floats: [{ left: 9, top: 20, width: 90, height: 40, corner: 20 }],
      bands: [{ start: top + 100, end: top + 300, ground: [0.9, 0.8, 0.7] }],
      quiet: alongBody(mainAnimal.animalBody).slice(0, 2).map(calmFor),
      tidy: 0.85,
      films: [shown],
      rules: [
        {
          left: 5,
          top: 99,
          width: 300,
          height: 1,
          paint: [1, 0.5, 0.2, 0.9],
        },
      ],
      prints: [
        {
          words: block(17),
          box: { left: 10, top: 20, width: 200, height: 50 },
        },
        {
          words: block(72),
          box: { left: 15, top: 120, width: 300, height: 90 },
        },
      ],
    })
    if (tick % 60 === 0) parts.push(takeNotes())
  }
  pond.forgetFilms(new Set())
  pond.drop()
  return parts
}

describe.each([
  ['a computer', COMPUTER],
  ['a phone', PHONE],
])('the water tells the graphics card the same on %s', (_, screen) => {
  test('while koi swim', () => {
    expect(watch(screen, 1000, 3)).toMatchSnapshot()
  })

  test('at the fall', () => {
    expect(watch(screen, FALL_START_PX + 600, 9)).toMatchSnapshot()
  })

  test('under the dragon', () => {
    expect(watch(screen, BELOW_THE_FALL_PX, 5)).toMatchSnapshot()
  })
})

import { describe, expect, test } from 'bun:test'
import { AnimalBody } from '@/components/effects/koi/body/animal-body'
import {
  FallScene,
  makeDragonRig,
} from '@/components/effects/koi/falling/fall-scene'
import { TICK } from '@/components/effects/koi/shared/clock'

import { World } from '@/components/effects/koi/world/world'

const TOP = 40_000
const quiet = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function flying({ width, height } = { width: 1440, height: 810 }, seed = 4) {
  const view = { width, height, top: TOP }
  const world = new World(view, quiet, { seed, most: 0 })
  world.river.lay({
    width: view.width,
    height: 100_000,
    fall: { top: 1000, bottom: 1810 },
  })
  world.fallScene.planCamera(view.width, view.height)
  world.fallStretch = { start: 1000, travel: 2000 }
  world.start(TOP)
  for (let i = 0; i < 240; i++) world.tick(TOP)
  return world
}

describe('the bite', () => {
  test('he opens wide, the pearl is between his teeth, he shuts, chews and swallows', () => {
    const world = flying()
    const { flight, view } = world
    const { animalBody } = world.mainAnimal
    expect(world.activity).toBe('fly')
    world.feed(
      Math.max(120, Math.min(1320, flight.x + Math.cos(flight.heading) * 420)),
      view.top + 400
    )
    expect(world.food[0]?.kind).toBe('pearl')
    let widest = 0
    for (let i = 0; i < 600 && world.bites === 0; i++) {
      world.tick(TOP)
      widest = Math.max(widest, animalBody.head.jaw)
    }
    expect(world.bites).toBe(1)
    expect(widest).toBeGreaterThan(1.3)

    let last = world.food[0]
    let gap = 0
    while (world.meal.mouthfuls.length > 0) {
      const { x, y } = flight.held
      last = world.food[0] ?? last
      gap = Math.hypot((last?.x ?? 0) - x, (last?.y ?? 0) - y)
      world.tick(TOP)
    }
    expect(gap).toBeLessThan(animalBody.head.frame.unit * 0.4)
    expect(animalBody.head.jaw).toBeLessThan(0.1)

    const lumps: number[] = []
    let chews = 0
    let isOpen = false
    for (let time = 0; time < 2.3; time += TICK) {
      world.tick(TOP)
      if (animalBody.lump) lumps.push(animalBody.lump.at)
      if (time > 1) continue
      if (!isOpen && animalBody.head.jaw > 0.2) chews++
      isOpen = animalBody.head.jaw > 0.2
    }
    expect(chews).toBeGreaterThanOrEqual(2)
    expect(lumps.length).toBeGreaterThan(40)
    expect(lumps).toEqual(lumps.toSorted((a, b) => a - b))
    expect(animalBody.lump).toBeNull()
  })
})

test('nothing pulls the pearl to him: it only sinks until his jaws are there', () => {
  for (const seed of [4, 7, 11]) {
    const world = flying({ width: 1440, height: 810 }, seed)
    world.feed(720, world.view.top + 380)
    let [crumb] = world.foodPieces
    for (let i = 0; i < 900 && world.bites === 0; i++) {
      const was = { ...crumb }
      world.tick(TOP)
      ;[crumb] = world.foodPieces
      if (!crumb || world.bites > 0) break
      const far = Math.hypot(crumb.x - (was.x ?? 0), crumb.y - (was.y ?? 0))
      expect(far).toBeLessThan(1)
    }
    expect(world.bites).toBe(1)
  }
})

test('with his catch he leaps, shakes it, and lands on his way again', () => {
  const world = flying()
  const { flight, view } = world
  const { animalBody } = world.mainAnimal
  world.feed(720, view.top + 400)
  while (world.bites === 0) world.tick(TOP)
  const calm = animalBody.head.yaw
  let high = 0
  let shaken = 0
  let aside = 0
  for (let time = 0; time < 1.8; time += TICK) {
    world.tick(TOP)
    const [head] = animalBody.spine
    const { x, y, heading } = flight
    const dx = (head?.x ?? 0) - x
    const dy = (head?.y ?? 0) - y
    aside = dy * Math.cos(heading) - dx * Math.sin(heading)
    high = Math.max(high, Math.abs(aside))
    shaken = Math.max(shaken, Math.abs(animalBody.head.yaw - calm))
  }
  expect(high).toBeGreaterThan(animalBody.unit)
  expect(shaken).toBeGreaterThan(0.2)
  expect(Math.abs(aside)).toBeLessThan(animalBody.unit)
})

test('the head leaps, and the body behind it does not go through that', () => {
  const world = flying()
  const { flight, mainAnimal } = world
  const { spine, unit } = mainAnimal.animalBody
  for (let i = 0; i < 5; i++) world.feed(720, world.view.top + 400)
  let head = 0
  let body = 0
  let sway: number | null = null
  for (let time = 0; time < 40 && flight.chewing.eaten < 5; time += TICK) {
    const was = spine.map(({ x, y }) => ({ x, y }))
    world.tick(TOP)
    for (const [i, most] of [
      [0, 'head'],
      [80, 'body'],
    ] as const) {
      const from = was[i]
      const to = spine[i]
      const next = spine[i + 1]
      if (!(from && to && next)) continue
      const way = Math.atan2(to.y - next.y, to.x - next.x)
      const aside =
        (to.y - from.y) * Math.cos(way) - (to.x - from.x) * Math.sin(way)
      if (most === 'head') head = Math.max(head, Math.abs(aside))
      else {
        /** It swings along softly, and never at a blow. */
        body = Math.max(body, Math.abs(aside - (sway ?? aside)))
        sway = aside
      }
    }
  }
  expect(head).toBeGreaterThan(unit * 0.08)
  expect(body).toBeLessThan(unit * 0.07)
}, 60_000)

describe('five pearls', () => {
  for (const [name, far] of [
    ['at one spot', 0],
    ['side by side', 130],
  ] as const) {
    test(`${name}: every one gets its own chomps, and the last the greatest feast`, () => {
      const world = flying()
      const { chewing } = world.flight
      for (let i = 0; i < 5; i++) {
        world.feed(460 + i * far, world.view.top + 400)
      }
      const slams: number[] = []
      const greats: number[] = []
      for (let time = 0; time < 40 && chewing.eaten < 5; time += TICK) {
        const { eaten } = chewing
        world.tick(TOP)
        if (chewing.eaten > eaten) {
          slams.push(chewing.slams)
          greats.push(chewing.great)
        }
      }
      expect(greats).toHaveLength(5)
      const each = slams.map((all, i) => all - (slams[i - 1] ?? 0))
      expect(Math.min(...each)).toBeGreaterThanOrEqual(2)
      expect(each[4]).toBeGreaterThanOrEqual(6)
      expect(greats[4]).toBe(1)
      for (let time = 0; time < 0.1; time += TICK) world.tick(TOP)
      expect(world.food).toHaveLength(0)
    }, 60_000)
  }
})

test('a leg that moves along the body never jumps to a new direction', () => {
  const beast = makeDragonRig()
  const figure = new AnimalBody(3.4, 1.12, beast)
  const scene = new FallScene(beast.fallPath, figure)
  scene.planCamera(1440, 810)
  scene.take(0, 0, true)
  let most = 0
  for (const at of [0.5, 0.72, 0.94, 0.96, 0.98]) {
    scene.pose(at, TICK, { top: 0 })
    let before = figure.frameAt(0).ahead
    for (let share = 0; share <= 1; share += 0.0005) {
      const { ahead } = figure.frameAt(share)
      const same = ahead.reduce((sum, v, i) => sum + v * (before[i] ?? 0), 0)
      most = Math.max(most, Math.acos(Math.min(1, same)) * (180 / Math.PI))
      before = ahead
    }
  }
  expect(most).toBeLessThan(5)
})

test('on a phone every tap is eaten, wherever it lands', () => {
  const screen = { width: 360, height: 780 }
  const times: number[] = []
  for (let seed = 1; seed <= 14; seed++) {
    const world = flying(screen, seed)
    /** They stand far up the page, and must not pull at him from there. */
    world.people = { left: 0, top: 600, width: 360, height: 400 }
    world.feed(
      screen.width * (0.15 + 0.05 * ((seed * 37) % 14)),
      world.view.top + screen.height * (0.25 + 0.036 * ((seed * 23) % 14))
    )
    let time = 0
    for (; world.bites === 0 && time < 8; time += TICK) world.tick(TOP)
    expect(world.bites).toBe(1)
    times.push(time)
  }
  times.sort((a, b) => a - b)
  expect(times[7]).toBeLessThan(2.8)
}, 60_000)

test('on a phone he still eats when the last picture looks in from above', () => {
  const screen = { width: 360, height: 780 }
  const eaten = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const world = flying(screen, seed)
    const { top } = world.view
    world.people = { left: 0, top: top - 270, width: 360, height: 400 }
    for (let time = 0; time < 2; time += TICK) world.tick(TOP)
    world.feed(180, top + 500)
    for (let time = 0; world.bites === 0 && time < 8; time += TICK)
      world.tick(TOP)
    return world.bites
  })
  expect(eaten).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
}, 60_000)

test('what he has eaten never hangs in the air', () => {
  const flick = flying()
  flick.feed(flick.flight.betweenJaws.x, flick.flight.betweenJaws.y)
  while (flick.meal.mouthfuls.length === 0) flick.tick(TOP)
  for (let i = 1; i <= 30; i++) flick.tick(TOP - i * 120)
  const [mouthful] = flick.meal.mouthfuls
  const { held } = flick.flight
  if (mouthful) {
    expect(Math.hypot(mouthful.x - held.x, mouthful.y - held.y)).toBeLessThan(1)
  }
  for (let i = 0; i < 60; i++) flick.tick(TOP - 3600)
  expect(flick.meal.mouthfuls).toHaveLength(0)

  const climb = flying()
  climb.start(1000 + 2000 * 0.2)
  expect(climb.activity).toBe('scene')
  const [x, y] = climb.mainAnimal.animalBody.head.frame.at
  climb.feed(x, y)
  for (let i = 0; i < 5; i++) climb.tick(1400)
  expect(climb.bites).toBe(1)
  expect(climb.food).toHaveLength(0)
})

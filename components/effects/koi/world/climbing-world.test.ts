import { describe, expect, test } from 'bun:test'
import { TICK } from '@/components/effects/koi/shared/clock'

import { River } from '@/components/effects/koi/water/river'
import { ClimbingWorld, fallStretchOf } from './climbing-world'
import type { Activity } from './world'

const SCREEN = { width: 1440, height: 900 }
const PAGE = 30_000
const FALL = { top: 12_000, travel: 7200 }
const HERO = PAGE - SCREEN.height
const LOWER_END = FALL.top + FALL.travel

function worldAt(top: number) {
  const nothing = () => undefined
  const world = new ClimbingWorld(
    { ...SCREEN, top },
    { splash: nothing, ring: nothing, streak: nothing },
    { seed: 4 }
  )
  world.river.lay({
    width: SCREEN.width,
    height: PAGE,
    fall: { top: LOWER_END, bottom: LOWER_END + SCREEN.height },
    isBelow: true,
  })
  world.fallScene.planCamera(SCREEN.width, SCREEN.height)
  world.fallStretch = fallStretchOf(true, FALL)
  world.start(top)
  return world
}

function climb(
  world: ClimbingWorld,
  { from, to, speed }: { from: number; to: number; speed: number },
  each: () => void = () => undefined
) {
  const beats: Activity[] = [world.activity]
  const seconds = Math.abs(to - from) / speed
  const way = Math.sign(to - from)
  for (let time = 0; time < seconds; time += TICK) {
    world.tick(from + way * speed * time)
    if (beats.at(-1) !== world.activity) beats.push(world.activity)
    each()
  }
  return beats
}

describe('the fall, met from below', () => {
  test('a page that runs down keeps its own numbers', () => {
    expect(fallStretchOf(false, FALL)).toEqual({ start: 12_000, travel: 7200 })
  })

  test('the water holds still while the reader climbs through the fall', () => {
    const world = worldAt(HERO)
    expect(world.waterHeightOf(LOWER_END + 500)).toBe(LOWER_END + 500)
    expect(world.waterHeightOf(LOWER_END - 3000)).toBe(LOWER_END)
    expect(world.waterHeightOf(FALL.top)).toBe(LOWER_END)
    expect(world.waterHeightOf(FALL.top - 500)).toBe(LOWER_END - 500)
  })

  test('its story plays forward on the way up', () => {
    const world = worldAt(LOWER_END + 400)
    let last = 0
    const beats = climb(
      world,
      { from: LOWER_END + 400, to: FALL.top - 900, speed: 1200 },
      () => {
        if (world.activity !== 'scene') return
        expect(world.storyProgress).toBeGreaterThanOrEqual(last - 1e-9)
        last = world.storyProgress
      }
    )
    expect(beats.slice(0, 3)).toEqual(['swim', 'scene', 'fly'])
    expect(last).toBeGreaterThan(0.99)
  })

  test('and backward on the way down, to a koi again', () => {
    const world = worldAt(FALL.top + 100)
    expect(world.storyProgress).toBeGreaterThan(0.95)
    const beats = climb(world, {
      from: FALL.top + 100,
      to: LOWER_END + 900,
      speed: 1200,
    })
    expect(beats.slice(0, 2)).toEqual(['scene', 'swim'])
  })

  test('nothing in the river is carried up the page', () => {
    const world = worldAt(HERO)
    climb(world, { from: HERO, to: HERO - 3000, speed: 300 }, () => {
      expect(world.carried).toBe(0)
    })
    expect(world.activity).toBe('swim')
  })
})

describe('the river below the fall', () => {
  const river = new River()
  river.lay({
    width: 1440,
    height: PAGE,
    fall: { top: LOWER_END, bottom: LOWER_END + 900 },
    isBelow: true,
  })

  test('runs down, fast at the foot of the fall and quiet at the hero', () => {
    const foot = river.speedAt(LOWER_END + 900)
    const middle = river.speedAt(LOWER_END + 4000)
    const hero = river.speedAt(PAGE)
    expect(foot).toBeGreaterThan(middle)
    expect(middle).toBeGreaterThan(hero)
    expect(hero).toBeGreaterThan(0)
  })

  test('is not there above the fall', () => {
    expect(river.speedAt(LOWER_END - 10)).toBe(0)
  })
})

import { describe, expect, test } from 'bun:test'
import {
  type AnimalBody,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import { shortestTurnPath } from '@/components/effects/koi/motion/shortest-turn-path'
import { TICK } from '@/components/effects/koi/shared/clock'
import { turnBetween } from '@/components/effects/koi/shared/numbers'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { World } from '@/components/effects/koi/world/world'
import { makeDragonRig } from './fall-scene'

const SPAN = { start: 9940, travel: 7200 }
const beast = makeDragonRig()
const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

/** In the coil the thin end of the tail is meant to curl. In the air it is not. */
const BODY = { home: 1, scene: 0.85 } as const

/** The sharpest turn of the body within three of its own widths, in degrees. */
function sharpest(
  { spine, halfAt }: Pick<AnimalBody, 'spine' | 'halfAt'>,
  body: number
): number {
  const far = [0]
  for (let i = 1; i < SPINE_POINTS; i++) {
    const a = spine[i - 1]
    const b = spine[i]
    if (!(a && b)) continue
    far.push((far[i - 1] ?? 0) + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z))
  }
  const even = ((far.at(-1) ?? 0) / (SPINE_POINTS - 1)) * 2.01
  const after = (from: number, by: number) => {
    let i = from
    while (i < SPINE_POINTS - 1 && (far[i] ?? 0) - (far[from] ?? 0) < by) i++
    return i
  }
  const way = (from: number, to: number) => {
    const a = spine[from]
    const b = spine[to]
    if (!(a && b)) return [0, 0, 0] as const
    const long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1
    return [(b.x - a.x) / long, (b.y - a.y) / long, (b.z - a.z) / long] as const
  }
  let most = 0
  for (let i = 1; i < SPINE_POINTS * body; i++) {
    const wide = Math.max(halfAt(i / (SPINE_POINTS - 1)) * 2, even)
    const [j, k, l] = [after(i, wide), after(i, wide * 2), after(i, wide * 3)]
    if ((far[l] ?? 0) - (far[i] ?? 0) < wide * 2.9) break
    const [ax, ay, az] = way(i, j)
    const [bx, by, bz] = way(k, l)
    const same = Math.min(1, Math.max(-1, ax * bx + ay * by + az * bz))
    most = Math.max(most, (Math.acos(same) * 180) / Math.PI)
  }
  return most
}

function goesBack(
  { width, height }: { width: number; height: number },
  { seed, speed }: { seed: number; speed: number }
) {
  const far = SPAN.start + SPAN.travel + 900
  const world = new World({ width, height, top: far }, quiet, { seed, beast })
  world.river.lay({
    width,
    height: 60_000,
    fall: { top: SPAN.start, bottom: SPAN.start + height },
  })
  world.fallScene.planCamera(width, height)
  world.fallStretch = SPAN
  world.start(far)
  for (let time = 0; time < 5; time += TICK) world.tick(far)
  const { animalBody } = world.mainAnimal
  const beats = new Set<string>()
  let scroll = far
  let most = 0
  let grows = 1
  let size = animalBody.halfAt(0.02)
  for (let time = 0; time < 11; time += TICK) {
    scroll = Math.max(scroll - speed * TICK, SPAN.start - 1500)
    world.tick(scroll)
    const now = animalBody.halfAt(0.02)
    if (world.activity === 'home')
      grows = Math.max(grows, now / size, size / now)
    size = now
    beats.add(world.activity)
    if (world.activity === 'home' || world.activity === 'scene') {
      most = Math.max(
        most,
        sharpest(
          { spine: animalBody.spine, halfAt: (at) => animalBody.halfAt(at) },
          BODY[world.activity]
        )
      )
    }
  }
  return { most, grows, beats: [...beats] }
}

describe('from dragon back to koi', () => {
  for (const [name, screen] of [
    ['a computer', { width: 1440, height: 810 }],
    ['a phone', { width: 360, height: 780 }],
  ] as const) {
    test(`on ${name} it never folds, however fast the reader goes back`, () => {
      for (const speed of [900, 2500, 7000]) {
        for (const seed of [2, 5]) {
          const { most, grows, beats } = goesBack(screen, { seed, speed })
          expect(beats).toEqual(['fly', 'home', 'scene', 'swim'])
          expect(most).toBeLessThan(120)
          expect(grows).toBeLessThan(1.2)
        }
      }
    }, 60_000)
  }

  test('the way onto another course has only round turns', () => {
    const from = { x: 0, y: 0, heading: 0 }
    for (const [x, y, heading] of [
      [400, 0, Math.PI],
      [-300, 20, 0],
      [10, 10, 2],
      [0, 0, Math.PI],
    ] as const) {
      const way = [
        [0, 0, 0],
        ...shortestTurnPath(from, { x, y, heading }, 80),
      ] as const
      const courses = way
        .slice(1)
        .map((to, i) =>
          Math.atan2(to[1] - (way[i]?.[1] ?? 0), to[0] - (way[i]?.[0] ?? 0))
        )
      for (const [i, course] of courses.slice(1).entries()) {
        expect(Math.abs(turnBetween(courses[i] ?? 0, course))).toBeLessThan(0.2)
      }
      const last = courses.at(-1) ?? 0
      expect(Math.abs(turnBetween(last, heading))).toBeLessThan(0.3)
    }
  })
})

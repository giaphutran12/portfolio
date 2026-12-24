import { beforeAll, describe, expect, test } from 'bun:test'
import {
  AnimalBody,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import { gapToSkin } from '@/components/effects/koi/body/body-legs'
import { LIMITS, seatOf } from '@/components/effects/koi/body/leg'
import { LEGS } from '@/components/effects/koi/body/leg-drawings'
import {
  cross,
  dot,
  from,
  size,
  take,
  unit,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'
import { FallScene, makeDragonRig } from './fall-scene'
import {
  growthAt,
  headDistanceAt,
  lengthAt,
  POSED,
  SLICES,
  unitAt,
} from './fall-story'

const STEPS = 200
const WINDOW = { width: 1440, height: 900 }

function animal(window = WINDOW) {
  const { fallPath, seats, legs } = makeDragonRig()
  const figure = new AnimalBody(3.4, 1.12, { legs, seats })
  const scene = new FallScene(fallPath, figure)
  scene.planCamera(window.width, window.height)
  return { rail: fallPath, figure, scene }
}

/** Where a spot of the window lies on the sheet the rail is drawn on. */
const onSheet = (scene: FallScene, x: number, y: number) => ({
  x: (x - WINDOW.width / 2) / scene.shot.zoom + scene.shot.x,
  y: (y - WINDOW.height / 2) / scene.shot.zoom + scene.shot.y,
})

/** How far a spot is from a line of spots. */
function toWay(
  way: readonly { x: number; y: number }[],
  spot: { x: number; y: number }
): number {
  let least = Number.POSITIVE_INFINITY
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]
    const b = way[i]
    if (!(a && b)) continue
    const dx = b.x - a.x
    const dy = b.y - a.y
    const t = Math.max(
      0,
      Math.min(
        1,
        ((spot.x - a.x) * dx + (spot.y - a.y) * dy) / (dx * dx + dy * dy)
      )
    )
    const far = (spot.x - a.x - dx * t) ** 2 + (spot.y - a.y - dy * t) ** 2
    if (far < least) least = far
  }
  return Math.sqrt(least)
}

const angle = (a: Vec3, b: Vec3) =>
  (Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) * 180) / Math.PI

describe('one rope, at 200 steps through the whole change', () => {
  interface Seen {
    at: number
    /** Widest step between neighbours, against the usual one. */
    gap: number
    /** Length of the body, measured along its samples, in units. */
    length: number
    /** Farthest any place of the body is from the way the head took. */
    off: number
    /** Smallest bend against the width of the body there. */
    bend: number
  }
  const seen: Seen[] = []
  const made = animal()

  beforeAll(() => {
    const { rail, figure, scene } = made
    const way: { x: number; y: number }[] = []
    const place = { x: 0, y: 0, z: 0, roll: 0, perspective: 1, faded: 0 }
    const start = headDistanceAt(rail, 0) - lengthAt(rail, 0) * unitAt(0)
    for (let far = start; far < headDistanceAt(rail, 1); far += 14) {
      const { x, y } = rail.read(far, place)
      way.push({ x, y })
    }
    for (let step = 0; step <= STEPS; step++) {
      const at = step / STEPS
      scene.pose(at, 0, { top: 0 })
      const own = unitAt(at)
      const line = figure.spine.map((spot) => ({
        ...onSheet(scene, spot.x, spot.y),
        near: spot.perspective,
      }))
      const usual = (figure.growth.length * own) / (SPINE_POINTS - 1)
      let gap = 0
      let length = 0
      let off = 0
      let bend = Number.POSITIVE_INFINITY
      for (const [i, spot] of line.entries()) {
        const last = line[i - 1]
        if (last) {
          const near = (spot.near + last.near) / 2
          const here = Math.hypot(spot.x - last.x, spot.y - last.y) / near
          length += here
          gap = Math.max(gap, here / usual)
        }
        const half = figure.halfAt(i / (SPINE_POINTS - 1)) / scene.shot.zoom
        if (i % 4 === 0) {
          const gap_ = toWay(way, spot)
          off = Math.max(off, gap_ / Math.max(4, half))
        }
        const reach = Math.max(2, Math.round(half / (usual * spot.near)))
        const a = line[i - reach]
        const c = line[i + reach]
        if (!(a && c) || half < 2) continue
        const first = Math.atan2(spot.y - a.y, spot.x - a.x)
        const second = Math.atan2(c.y - spot.y, c.x - spot.x)
        const turn = Math.abs(
          Math.atan2(Math.sin(second - first), Math.cos(second - first))
        )
        const far =
          (Math.hypot(spot.x - a.x, spot.y - a.y) +
            Math.hypot(c.x - spot.x, c.y - spot.y)) /
          2
        bend = Math.min(bend, far / Math.max(1e-6, turn) / (half * 2))
      }
      seen.push({ at, gap, length: length / own, off, bend })
    }
  })

  test('there is one spine and no gap in it', () => {
    expect(made.figure.spine).toHaveLength(SPINE_POINTS)
    for (const { gap } of seen) expect(gap).toBeLessThan(1.3)
  })

  test('its length changes only by growth', () => {
    for (const { at, length } of seen) {
      const grown = lengthAt(made.rail, at)
      expect(length / grown).toBeGreaterThan(0.97)
      expect(length / grown).toBeLessThan(1.03)
    }
    let last = 0
    for (const { at } of seen) {
      const now = lengthAt(made.rail, at)
      expect(now).toBeGreaterThan(last - 0.02)
      last = now
    }
  })

  test('every place of the body lies where the head has been', () => {
    const worst = Math.max(...seen.map(({ off }) => off))
    expect(worst).toBeLessThan(0.15)
  })

  test('no bend is tighter than 1.2 widths of the body', () => {
    const worst = seen.toSorted((a, b) => a.bend - b.bend)[0]
    expect(worst?.bend).toBeGreaterThan(1.2)
  })

  test('the head only ever goes on, and the tail never goes back', () => {
    const { rail } = made
    let head = 0
    let tail = 0
    for (let step = 0; step <= STEPS; step++) {
      const at = step / STEPS
      const now = headDistanceAt(rail, at)
      const end = now - lengthAt(rail, at) * unitAt(at)
      expect(now).toBeGreaterThanOrEqual(head - 1e-6)
      expect(end).toBeGreaterThanOrEqual(tail - 12)
      head = now
      tail = end
    }
  })

  test('going back shows the same line as going on', () => {
    const { figure, scene } = made
    const lineAt = (at: number) => {
      scene.pose(at, 0, { top: 0 })
      return figure.spine.map(({ x, y, roll }) => [x, y, roll])
    }
    const some = Array.from({ length: 21 }, (_, i) => i / 20)
    const on = some.map(lineAt)
    const back = some.toReversed().map(lineAt).toReversed()
    expect(back).toEqual(on)
  })
})

describe('the legs, at 200 steps', () => {
  test('four of them in two pairs, four claws each', () => {
    expect(LEGS).toHaveLength(4)
    for (const isHind of [false, true]) {
      const pair = LEGS.filter((leg) => leg.isHind === isHind)
      expect(pair.map(({ flank }) => flank).toSorted()).toEqual([-1, 1])
    }
    const { figure, scene } = animal()
    scene.pose((POSED[0] + POSED[1]) / 2, 0, { top: 0 })
    expect(figure.shapes).toHaveLength(4)
    for (const { toes } of figure.shapes) expect(toes).toHaveLength(4)
  })

  test('in the air all four are of one size, and they grow with the dragon', () => {
    const { figure, scene } = animal()
    let before = 0
    for (let step = 40; step <= 142; step++) {
      scene.pose(step / STEPS, 1 / 60, { top: 0 })
      const long = figure.shapes.map(
        ({ hip, knee, ankle }) =>
          size(take(knee, hip)) + size(take(ankle, knee))
      )
      if (long.length === 0) continue
      expect(long).toHaveLength(4)
      expect(Math.max(...long) / Math.min(...long)).toBeLessThan(1.15)
      const { grown } = figure.growth.legs[0] ?? { grown: 0 }
      expect(grown).toBeGreaterThanOrEqual(before)
      before = grown
    }
    expect(growthAt(makeDragonRig().fallPath, 0.4).legs[0]?.grown).toBeLessThan(
      0.6
    )
  })

  test('the back legs never run backwards along the way while he grows', () => {
    const { fallPath } = makeDragonRig()
    const { figure, scene } = animal()
    for (const leg of [2, 3]) {
      let before = Number.NEGATIVE_INFINITY
      for (let step = 60; step <= 300; step++) {
        const at = step / 300
        scene.pose(at, 1 / 60, { top: 0 })
        const long = lengthAt(fallPath, at) * unitAt(at)
        const hip = headDistanceAt(fallPath, at) - figure.seatOf(leg) * long
        expect(hip).toBeGreaterThan(before - 1)
        before = hip
      }
    }
  })

  test('they bend one way, stay on their place, and stay out of the body', () => {
    const { figure, scene } = animal()
    const last = new Map<number, Vec3>()
    let deepest = 0
    let jump = 0
    for (let step = 0; step <= STEPS; step++) {
      scene.pose(step / STEPS, 1 / 60, { top: 0 })
      for (const shape of figure.shapes) {
        const { hip, knee, ankle, hinge, leg, grown } = shape
        const upper = take(knee, hip)
        const lower = take(ankle, knee)
        const bend = angle(upper, lower)
        expect(bend).toBeGreaterThan(LIMITS.knee[0] - 0.5)
        expect(bend).toBeLessThan(LIMITS.knee[1] + 0.5)
        expect(dot(cross(upper, lower), hinge)).toBeGreaterThan(0)
        const share = figure.seatOf(leg)
        const { at } = figure.frameAt(share)
        const half = figure.halfAt(share)
        expect(size(take(hip, [...at])) / half).toBeLessThan(1.45)
        const before = last.get(leg)
        const way = unit(from(seatOf(figure.holdAt(share), 1), lower))
        if (before) jump = Math.max(jump, angle(before, way))
        last.set(leg, way)
        if (grown < 1) continue
        deepest = Math.min(deepest, gapToSkin(figure, shape, share).gap / half)
      }
    }
    expect(deepest).toBeGreaterThan(-0.12)
    expect(jump).toBeLessThan(25)
  })
})

describe('the change', () => {
  test('head, body and fins change together', () => {
    const { rail } = animal()
    const half = growthAt(rail, 0.4)
    for (const part of ['skull', 'girth', 'coat', 'antlers'] as const) {
      expect(half[part]).toBeGreaterThan(0.3)
      expect(half[part]).toBeLessThan(0.99)
    }
    const first = growthAt(rail, 0)
    expect([first.skull, first.coat, first.antlers, first.mane]).toEqual([
      0, 0, 0, 0,
    ])
    const last = growthAt(rail, 0.92)
    expect([last.skull, last.coat, last.antlers, last.mane]).toEqual([
      1, 1, 1, 1,
    ])
    expect(last.fins).toBe(0)
    expect(last.eyes).toBe(1)
    expect(SLICES.eyes[0]).toBeGreaterThan(SLICES.mane[1])
  })

  test('the face of the koi stays until the snout grows, the rest starts small', () => {
    const { rail } = animal()
    const early = growthAt(rail, 0.26)
    const middle = growthAt(rail, 0.33)
    for (const { skull, mark, antlers, side } of [early, middle]) {
      expect(skull).toBe(0)
      expect(mark).toBe(1)
      expect(side).toBe(0)
      expect(antlers).toBeGreaterThan(0.05)
      expect(antlers).toBeLessThan(0.7)
    }
    for (const { grown } of middle.legs) {
      expect(grown).toBeGreaterThan(0.2)
      expect(grown).toBeLessThan(0.95)
    }
    expect(middle.fins).toBeLessThan(early.fins)
  })

  test('the head is full grown when the legs are, not before', () => {
    const { rail } = animal()
    for (const at of [0.55, 0.6, 0.7]) {
      const { head, antlers, legs } = growthAt(rail, at)
      expect(head).toBeLessThan(0.9)
      expect(antlers).toBeLessThan(1)
      expect(legs[0]?.grown).toBeLessThan(1)
    }
    for (const at of [0, 0.3, 0.84, 0.92, 1]) {
      expect(growthAt(rail, at).head).toBe(1)
    }
  })

  test('the back half is not left thin while he grows, and nothing jumps', () => {
    const { figure, scene } = animal()
    const thin = (at: number) => {
      scene.pose(at, 0, { top: 0 })
      const [head] = figure.spine
      const back = figure.spine[Math.round(SPINE_POINTS * 0.6)]
      return back && head ? back.heft / head.heft : 0
    }
    expect(thin(0.62)).toBeGreaterThan(1.2)
    for (const at of [0.2, 0.85, 0.9, 0.93, 1]) expect(thin(at)).toBe(1)
    let last: number[] = []
    for (let step = 0; step <= 1000; step++) {
      scene.pose(step / 1000, 0, { top: 0 })
      const now = [
        figure.head.frame.unit / figure.unit,
        ...figure.spine.map(({ heft }) => heft),
      ]
      for (const [i, value] of now.entries()) {
        const was = last[i] ?? value
        expect(Math.abs(value / was - 1)).toBeLessThan(0.03)
      }
      last = now
    }
  })

  test.each([
    1, 1.45,
  ])('the whole animal stays in the window, on a laptop and on a phone, %d times his size', (size) => {
    for (const window of [WINDOW, { width: 390, height: 844 }]) {
      const { figure, scene } = animal(window)
      scene.size = size
      for (let step = 0; step <= 186; step += 3) {
        scene.pose(step / STEPS, 0, { top: 0 })
        const [head] = figure.spine
        expect(head?.x).toBeGreaterThan(0)
        expect(head?.x).toBeLessThan(window.width)
        expect(head?.y).toBeGreaterThan(0)
        expect(head?.y).toBeLessThan(window.height)
        const inside = figure.spine.filter(
          ({ x, y }) => x > 0 && x < window.width && y > 0 && y < window.height
        )
        expect(inside.length / SPINE_POINTS).toBeGreaterThan(0.8)
      }
    }
  })
})

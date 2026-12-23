import { beforeAll, describe, expect, test } from 'bun:test'
import { climbAt } from '@/components/effects/koi/gorge'
import { mix } from '@/components/effects/koi/numbers'
import { Dragon } from './dragon'
import { LEGS, LIMITS } from './leg'
import { LINKS } from './rope'
import { Scene } from './stage'
import { POSED, partOf, SLICES, type Slice } from './story'
import { cross, dot, size, take, unit, type Vec3 } from './vectors'

const WINDOW = { width: 1440, height: 900 }

function sceneFor({ width, height }: typeof WINDOW) {
  const scene = new Scene(new Dragon())
  const lip = height * 0.25
  const foot = height * 0.92
  const half = width < 800 ? width * 0.47 : Math.min(500, width * 0.28)
  scene.lay({
    width,
    height,
    lip,
    foot,
    climbX: (y) =>
      mix(
        width / 2 - half,
        width / 2 + half,
        climbAt((y - lip) / (foot - lip))
      ),
  })
  return scene
}

const angle = (a: Vec3, b: Vec3) =>
  (Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) * 180) / Math.PI

const places = Array.from({ length: 201 }, (_, i) => i / 200)
const middle = (POSED[0] + POSED[1]) / 2

describe('the legs, in every part of the scroll', () => {
  interface Seen {
    /** Left and right legs are mirrored, so they turn opposite ways. */
    way: number
    at: number
    leg: number
    knee: number
    ankle: number
    /** Lengths against the size of the body where the leg sits. */
    bones: number[]
    gap: number
    toes: number
    claws: number[]
    hipOut: number
  }
  const seen: Seen[] = []

  beforeAll(() => {
    const scene = sceneFor(WINDOW)
    const { dragon } = scene
    for (const at of places) {
      for (let i = 0; i < 3; i++) scene.pose(at, 1 / 60)
      const length = scene.lengthAt(at)
      for (const shape of dragon.shapes) {
        const leg = shape.leg
        if (shape.grown < 1) continue
        const share = (dragon.seats[leg] ?? 0) / length
        const hold = dragon.rope.hold(share, {
          at: [0, 0, 0],
          back: [1, 0, 0],
          up: [0, 1, 0],
          side: [0, 0, 1],
          half: 1,
          light: 1,
        })
        const by = hold.half / (dragon.legs[leg]?.home ?? 1)
        const upper = take(shape.knee, shape.hip)
        const lower = take(shape.ankle, shape.knee)
        const foot = take(shape.palm, shape.ankle)
        const flank = dragon.legs[leg]?.plan.flank ?? 1
        const turn = Math.sign(dot(cross(lower, foot), shape.hinge)) * -flank
        seen.push({
          at,
          leg,
          way: Math.sign(dot(cross(upper, lower), shape.hinge)),
          knee: angle(upper, lower),
          ankle: angle(lower, foot) * turn,
          bones: [size(upper) / by, size(lower) / by, size(foot) / by],
          gap: dragon.gapAt(shape, share).gap / by,
          toes: shape.toes.length,
          claws: shape.toes.map(({ pad, tip }) => size(take(tip, pad)) / by),
          hipOut: size(take(shape.hip, hold.at)) / hold.half,
        })
      }
    }
  })

  test('there are exactly four, in two pairs, each with four talons', () => {
    expect(LEGS).toHaveLength(4)
    for (const isHind of [false, true]) {
      const pair = LEGS.filter((leg) => leg.isHind === isHind)
      expect(pair.map(({ flank }) => flank).toSorted()).toEqual([-1, 1])
    }
    const inPose = seen.filter(({ at }) => at >= POSED[0] && at <= POSED[1])
    for (const at of new Set(inPose.map((leg) => leg.at))) {
      expect(inPose.filter((leg) => leg.at === at)).toHaveLength(4)
    }
    expect(seen.every(({ toes }) => toes === 4)).toBe(true)
  })

  test('knees and ankles only bend the way they can', () => {
    for (const { knee, ankle, way, leg } of seen) {
      expect(way).toBe(-(LEGS[leg]?.flank ?? 0))
      expect(knee).toBeGreaterThanOrEqual(LIMITS.knee[0] - 0.01)
      expect(knee).toBeLessThanOrEqual(LIMITS.knee[1] + 0.01)
      expect(ankle).toBeGreaterThanOrEqual(LIMITS.ankle[0] - 0.01)
      expect(ankle).toBeLessThanOrEqual(LIMITS.ankle[1] + 0.01)
    }
  })

  test('a grown leg keeps its lengths, and stays on its hip', () => {
    for (const { leg, bones, hipOut } of seen) {
      const plan = LEGS[leg]
      for (const [i, long] of bones.entries()) {
        expect(long).toBeCloseTo(plan?.bones[i] ?? 0, 1)
      }
      expect(hipOut).toBeLessThan(1.35)
    }
  })

  test('no foot ever goes into the body', () => {
    const worst = Math.min(...seen.map(({ gap }) => gap))
    expect(worst).toBeGreaterThan(-4)
  })
})

describe('the rope', () => {
  test('it is one unbroken line from the skull to the tip', () => {
    const scene = sceneFor(WINDOW)
    const { rope } = scene.dragon
    for (const at of places) {
      scene.pose(at, 1 / 60)
      const step = scene.lengthAt(at) / (LINKS - 1)
      for (let i = 1; i < LINKS; i++) {
        const far = Math.hypot(
          (rope.x[i] ?? 0) - (rope.x[i - 1] ?? 0),
          (rope.y[i] ?? 0) - (rope.y[i - 1] ?? 0)
        )
        expect(far).toBeLessThan(step * 1.8 + 1)
      }
    }
  })

  test('it only gets longer, and lies free of itself until it goes behind', () => {
    const scene = sceneFor(WINDOW)
    const { rope } = scene.dragon
    let last = 0
    for (const at of places) {
      const length = scene.lengthAt(at)
      expect(length).toBeGreaterThanOrEqual(last)
      last = length
      if (at > SLICES.behind[0]) continue
      scene.pose(at, 0)
      for (let i = 0; i < LINKS; i += 4) {
        for (let j = i + 60; j < LINKS; j += 4) {
          const far = Math.hypot(
            (rope.x[i] ?? 0) - (rope.x[j] ?? 0),
            (rope.y[i] ?? 0) - (rope.y[j] ?? 0)
          )
          const room = (rope.half[i] ?? 0) + (rope.half[j] ?? 0)
          const along = ((j - i) / LINKS) * length
          if (along > room * 1.6) expect(far).toBeGreaterThan(room * 0.98)
        }
      }
    }
  })

  test('at the end of the change it lies as in the drawing', () => {
    const scene = sceneFor(WINDOW)
    const { dragon } = scene
    for (let i = 0; i < 90; i++) scene.pose(middle, 1 / 60)
    const spot = { x: 0, y: 0, z: 0, half: 0, roll: 0, light: 0 }
    for (let i = 0; i < LINKS; i += 6) {
      dragon.pose.read((i / (LINKS - 1)) * dragon.full, spot)
      const off = Math.hypot(
        (dragon.rope.x[i] ?? 0) - spot.x,
        (dragon.rope.y[i] ?? 0) - spot.y
      )
      expect(off).toBeLessThan(14)
      expect(dragon.rope.half[i]).toBeCloseTo(spot.half, 0)
    }
  })

  test('going back shows the same pictures as going on', () => {
    const line = (order: readonly number[]) => {
      const scene = sceneFor(WINDOW)
      const found = new Map<number, number[]>()
      for (const at of order) {
        scene.pose(at, 0)
        const { x, y, half } = scene.dragon.rope
        found.set(at, [...x, ...y, ...half])
      }
      return found
    }
    const some = places.filter((_, i) => i % 10 === 0)
    const on = line(some)
    const back = line(some.toReversed())
    for (const at of some) expect(back.get(at)).toEqual(on.get(at) ?? [])
  })
})

describe('the story', () => {
  const ended = (slice: Slice) => SLICES[slice][1]

  test('the changes come in the order of the legend', () => {
    const order: Slice[] = [
      'climb',
      'leap',
      'whiskers',
      'antlers',
      'length',
      'frontLeft',
      'hindLeft',
      'mane',
      'eyes',
      'flight',
    ]
    const starts = order.map((slice) => SLICES[slice][0])
    expect(starts).toEqual(starts.toSorted((a, b) => a - b))
    expect(ended('eyes')).toBeLessThan(SLICES.flight[0])
  })

  test('every change runs from 0 to 1 and never back', () => {
    for (const slice of Object.keys(SLICES) as Slice[]) {
      let last = 0
      for (const at of places) {
        const now = partOf(at, slice)
        expect(now).toBeGreaterThanOrEqual(last)
        last = now
      }
      expect(partOf(0, slice)).toBe(0)
      expect(partOf(1, slice)).toBe(1)
    }
  })

  test('the whole dragon is on the screen in the pose, and gone at the end', () => {
    for (const window of [WINDOW, { width: 390, height: 844 }]) {
      const scene = sceneFor(window)
      scene.pose(middle, 0)
      const { rope, shapes } = scene.dragon
      const { x, y, zoom } = scene.camera
      const across = (a: number) => (a - x) * zoom + window.width / 2
      const down = (a: number) => (a - y) * zoom + window.height / 2
      expect(across(Math.min(...rope.x) - 120)).toBeGreaterThan(-60)
      for (const { toes } of shapes) {
        for (const { tip } of toes) {
          expect(across(tip[0])).toBeLessThan(window.width + 1)
          expect(down(tip[1])).toBeLessThan(window.height)
        }
      }
      scene.pose(1, 0)
      const seen = rope.x.filter((at, i) => {
        const u = across(at)
        const v = down(rope.y[i] ?? 0)
        return u > 0 && u < window.width && v > 0 && v < window.height
      })
      expect(seen).toHaveLength(0)
    }
  })
})

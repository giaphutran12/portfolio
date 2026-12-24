import { describe, expect, test } from 'bun:test'
import { makeDragonRig } from '@/components/effects/koi/falling/fall-scene'
import { FASTEST_TURN } from '@/components/effects/koi/motion/flight-motion'
import { WindowLag } from '@/components/effects/koi/motion/window-lag'
import { TICK } from '@/components/effects/koi/shared/clock'
import {
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { type Activity, World } from '@/components/effects/koi/world/world'
import { DIVE_TURN } from './flight'

const SCREEN = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }
const SPAN = { start: 9940, travel: 7200 }
const AFTER = SPAN.start + SPAN.travel
const FAR = AFTER + 5000
/** A page long enough for the longest flick, down and up. */
const PAGE = 60_000
const HEADER = 60
/** Seconds after the last scroll until all is as usual, and until he dances. */
const SETTLED = 0.8
const DANCES = 1

/** One for all lives here: it takes the longest to make. */
const beast = makeDragonRig()

const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function worldAt(top: number, { seed = 4, screen = SCREEN, rests = 5 } = {}) {
  const world = new World({ ...screen, top }, quiet, { seed, beast })
  world.river.lay({
    width: screen.width,
    height: PAGE,
    fall: { top: SPAN.start, bottom: SPAN.start + screen.height },
  })
  world.fallScene.planCamera(screen.width, screen.height)
  world.fallStretch = SPAN
  world.start(top)
  for (let time = 0; time < rests; time += TICK) world.tick(top)
  return world
}

type Part = readonly [pixels: number, seconds: number]

interface Seen {
  /** Seconds since the wheel stopped, below 0 while it runs. */
  since: number
  /** Seconds since it began. */
  time: number
  beat: Activity
  head: Point
  mouth: Point
  /** Pixels the head moved in the window in this frame. */
  step: number
  length: number
  heading: number
  spin: number
  speed: number
  isDiving: boolean
  at: number
  /** The body, in pixels of the window. */
  line: Point[]
  hasJumped: boolean
}

const lengthOf = (line: readonly Point[]) =>
  line.reduce((sum, { x, y }, i) => {
    const last = line[i - 1]
    return last ? sum + Math.hypot(x - last.x, y - last.y) : 0
  }, 0)

/** Turns the wheel, waits, and writes down every frame. */
function flick(world: World, from: number, parts: readonly Part[], after = 1) {
  const seen: Seen[] = []
  const total = parts.reduce((sum, [, seconds]) => sum + seconds, 0)
  let scroll = from
  let time = 0
  let last: Point | null = null
  world.takeJump()
  for (const [pixels, seconds] of [...parts, [0, after] as const]) {
    const frames = Math.round(seconds / TICK)
    for (let i = 0; i < frames; i++) {
      scroll += pixels / frames
      world.tick(scroll)
      time += TICK
      const { mainAnimal, flight, view, activity, storyProgress, dive } = world
      const { animalBody } = mainAnimal
      const [x, y] = animalBody.head.frame.at
      const head = { x, y: y - view.top }
      seen.push({
        since: time - total,
        time,
        beat: activity,
        head,
        mouth: { x: flight.jawTips.x, y: flight.jawTips.y - view.top },
        step: last ? Math.hypot(head.x - last.x, head.y - last.y) : 0,
        length: lengthOf(animalBody.spine),
        heading: flight.heading,
        spin: flight.turnSpeed,
        speed: flight.speed,
        isDiving: dive.isOn,
        at: storyProgress,
        line: animalBody.spine.map((spot) => ({
          x: spot.x,
          y: spot.y - view.top,
        })),
        hasJumped: world.takeJump(),
      })
      last = head
    }
  }
  return seen
}

/** How far a spot is inside the window, below 0 when it is out. */
const inside = ({ x, y }: Point, { width, height } = SCREEN) =>
  Math.min(x, width - x, y, height - y)

/**
 * The longest his head is out of the window, in seconds. He may swim out over
 * the edge, but he is back within about a second.
 */
function goneFor(spots: readonly Point[], screen = SCREEN): number {
  let gone = 0
  let longest = 0
  for (const spot of spots) {
    gone = inside(spot, screen) < 0 ? gone + TICK : 0
    longest = Math.max(longest, gone)
  }
  return longest
}
const LONGEST = 1.15

const least = (values: readonly number[]) => Math.min(...values)
const most = (values: readonly number[]) => Math.max(...values)

const LENGTHS = [500, 2000, 4000, 9000] as const
const WAYS: readonly [string, (pixels: number) => readonly Part[]][] = [
  ['down', (pixels) => [[pixels, 0.3]]],
  ['up', (pixels) => [[-pixels, 0.3]]],
  [
    'down, then up',
    (pixels) => [
      [pixels, 0.3],
      [-pixels, 0.3],
    ],
  ],
]
const SEEDS = [4, 9, 13] as const

/** Lives that dance close to a side, and turn there when the page runs. */
const TURNS_AT_A_SIDE = [
  [{ width: 1440, height: 810 }, 3.5, [34, 48, 61]],
  [{ width: 360, height: 780 }, 5, [13, 14, 20]],
] as const

const flicks = WAYS.flatMap(([name, partsOf]) =>
  LENGTHS.flatMap((pixels) =>
    SEEDS.map((seed) => [name, pixels, seed, partsOf(pixels)] as const)
  )
)
/** Up needs page above it, and must not reach the fall. */
const startOf = (name: string) => (name === 'up' ? FAR + 9000 : FAR)

describe('the dragon at any speed of the wheel', () => {
  test.each(flicks)('%s %d px, life %d', (name, _, seed, parts) => {
    const from = startOf(name)
    const world = worldAt(from, { seed })
    const before = lengthOf(world.mainAnimal.animalBody.spine)
    const seen = flick(world, from, parts, 1.6)

    expect(seen.every(({ beat }) => beat === 'fly')).toBe(true)
    expect(seen.some(({ hasJumped }) => hasJumped)).toBe(false)
    expect(goneFor(seen.map(({ head }) => head))).toBeLessThan(LONGEST)
    expect(most(seen.map(({ step }) => step))).toBeLessThan(90)
    const off = seen.map(({ length }) => Math.abs(length / before - 1))
    expect(most(off)).toBeLessThan(0.03)

    for (const { since, speed, spin, isDiving } of seen) {
      if (since < SETTLED) continue
      expect(isDiving).toBe(false)
      expect(world.dive.isBusy).toBe(false)
      if (since >= DANCES) continue
      expect(speed).toBeLessThan(520)
      expect(Math.abs(spin)).toBeLessThanOrEqual(FASTEST_TURN + 1e-6)
    }
  })

  test.each([
    [PHONE, 4000],
    [PHONE, 9000],
    [{ width: 1920, height: 1080 }, 9000],
    [{ width: 1280, height: 640 }, 9000],
  ])('in a window of %o, %d px', (screen, pixels) => {
    for (const [name, partsOf] of WAYS) {
      const from = startOf(name)
      const world = worldAt(from, { screen })
      const seen = flick(world, from, partsOf(pixels), 1.2)
      const gone = goneFor(
        seen.map(({ head }) => head),
        screen
      )
      expect(gone).toBeLessThan(LONGEST)
      expect(most(seen.map(({ step }) => step))).toBeLessThan(90)
    }
  })

  test.each([
    [1, 0.6, 0.8],
    [-1, 0.2, 0.4],
  ])('head first the way of the reader, %d', (way, high, low) => {
    for (const seed of SEEDS) {
      const from = way > 0 ? FAR : FAR + 20_000
      const world = worldAt(from, { seed })
      const seen = flick(world, from, [[way * 8000, 1]], 0)
      for (const { time, heading, head, line } of seen) {
        /** Out of the wildest dance it has turned and found its place by then. */
        if (time < 0.6) continue
        expect(Math.sin(heading) * way).toBeGreaterThan(0.9)
        expect(head.y / SCREEN.height).toBeGreaterThan(high)
        expect(head.y / SCREEN.height).toBeLessThan(low)
        expect(head.y).toBeGreaterThan(HEADER + 40)
        /** The front half of the body streams out behind the head. */
        const back = line[40]
        expect((head.y - (back?.y ?? head.y)) * way).toBeGreaterThan(300)
      }
    }
  })

  test.each(
    TURNS_AT_A_SIDE.flatMap(([screen, rests, seeds]) =>
      [-1, 1].flatMap((way) =>
        seeds.map((seed) => [screen, way, seed, rests] as const)
      )
    )
  )('curling at a side of %o, way %d, his head stays in: life %d after %d s', (screen, way, seed, rests) => {
    const from = FAR + 15_000
    const world = worldAt(from, { seed, screen, rests })
    const seen = flick(world, from, [[way * 4600, 1]], 0)
    const secondsOut = (spots: readonly Point[]) =>
      spots.filter(({ x }) => x < 0 || x > screen.width).length * TICK
    expect(secondsOut(seen.map(({ head }) => head))).toBe(0)
    /** Turning on the spot, the tips of his jaws may brush the side. */
    expect(secondsOut(seen.map(({ mouth }) => mouth))).toBeLessThan(0.11)
  })

  test('a long dive is straight, and the faster, the more the tail swings', () => {
    const looks = [2400, 9000].map((pace) => {
      const world = worldAt(FAR)
      const seen = flick(world, FAR, [[pace * 1.5, 1.5]], 0)
      const { line } = seen.at(-1) as Seen
      const [head] = line as [Point]
      const tail = line.at(-1) as Point
      return {
        straight: Math.hypot(head.x - tail.x, head.y - tail.y) / lengthOf(line),
        stretch: world.flight.diveBlend,
      }
    })
    const [slow, fast] = looks
    expect(slow?.straight).toBeGreaterThan(0.95)
    expect(fast?.straight).toBeGreaterThan(0.98)
    expect(fast?.stretch).toBeGreaterThan((slow?.stretch ?? 1) + 0.2)
  })

  test('it brakes with one curve, not with a wiggle', () => {
    for (const [name, partsOf] of WAYS.slice(0, 2)) {
      for (const seed of SEEDS) {
        const from = startOf(name)
        const seen = flick(worldAt(from, { seed }), from, partsOf(4000), 0.6)
        const turns = seen
          .filter(({ since }) => since > 0.1)
          .map(({ heading }, i, all) =>
            turnBetween(all[i - 1]?.heading ?? heading, heading)
          )
        const left = turns.reduce((sum, turn) => sum + Math.max(0, turn), 0)
        const right = turns.reduce((sum, turn) => sum + Math.max(0, -turn), 0)
        expect(Math.min(left, right)).toBeLessThan(0.15)
      }
    }
  })

  test('from up to down it turns below the bar of the page', () => {
    for (const seed of SEEDS) {
      const world = worldAt(FAR + 9000, { seed })
      const parts: Part[] = [
        [-5000, 0.35],
        [4000, 0.3],
      ]
      const seen = flick(world, FAR + 9000, parts, 0.3)
      const turning = seen.filter(({ time }) => time > 0.35)
      expect(least(turning.map(({ head }) => head.y))).toBeGreaterThan(
        HEADER + 15
      )
    }
  })

  test('it turns round in a quick bend, and never folds', () => {
    for (const seed of SEEDS) {
      const world = worldAt(FAR, { seed })
      const seen = flick(
        world,
        FAR,
        [
          [4000, 0.3],
          [-4000, 0.3],
        ],
        0
      )
      const turned = seen.find(
        ({ time, heading }) => time > 0.3 && Math.sin(heading) < -0.8
      )
      expect(turned?.time).toBeLessThan(0.3 + 0.32)
      const quickest = DIVE_TURN * TICK + 1e-6
      const wide = world.mainAnimal.animalBody.halfAt(0.1) * 2
      for (const [i, { heading, line }] of seen.entries()) {
        const last = seen[i - 1]
        if (!last) continue
        const turn = Math.abs(turnBetween(last.heading, heading))
        expect(turn).toBeLessThan(quickest)
        expect(tightestOf(line)).toBeGreaterThan(wide * 1.1)
      }
    }
  })

  const travels = [-1, 1].flatMap((way) =>
    [SCREEN, PHONE].flatMap((screen) =>
      [700, 1200, 1700, 2400, 5000, 9000].map(
        (pace) => [way, screen, pace] as const
      )
    )
  )

  test.each(
    travels
  )('one straight vertical line, way %d, %o, at %d px/s', (way, screen, pace) => {
    for (const seed of SEEDS) {
      const from = way > 0 ? FAR : PAGE - 10_000
      const world = worldAt(from, { seed, screen })
      /** The slower the dive, the longer until the body has come round. */
      const seconds = Math.max(1.5, 4200 / pace)
      const seen = flick(world, from, [[way * pace * seconds, seconds]], 0)
      const steady = seen.filter(({ time }) => time > seconds * 0.6)
      const [first] = steady
      if (!first) throw new Error('no frames')
      for (const { head, heading, speed, line, step } of steady) {
        expect(Math.sin(heading) * way).toBeGreaterThan(0.9999)
        /** It flies as fast as the reader goes, */
        expect(Math.abs(speed / pace - 1)).toBeLessThan(0.05)
        /** so the page does not take it along: it stands in the window. */
        expect(Math.abs(head.x - first.head.x)).toBeLessThan(2)
        expect(step).toBeLessThan(3)
        /** What has gone through the bend hangs in a line behind the head. */
        const flown = pace * 0.25
        const near = line.filter(
          ({ y }) => Math.abs(y - head.y) < Math.min(flown, screen.height)
        )
        const behind = near.filter((_, i) => i < 40)
        const off = behind.map(({ x }) => Math.abs(x - head.x))
        expect(most(off)).toBeLessThan(12)
      }
    }
  })

  test.each([
    SCREEN,
    PHONE,
  ])('a long climb with short ways back, in %o', (screen) => {
    const from = PAGE - 4000
    const world = worldAt(from, { screen })
    const parts: Part[] = [
      [-4000, 0.3],
      [0, 0.5],
      [-9000, 0.6],
      [1500, 0.2],
      [-6000, 0.5],
      [0, 0.2],
      [-2000, 4],
      [3000, 0.3],
      [-3000, 0.3],
      [3000, 0.3],
      [-9000, 1],
    ]
    const seen = flick(world, from, parts, 1.5)
    expect(seen.every(({ beat }) => beat === 'fly')).toBe(true)
    expect(seen.some(({ hasJumped }) => hasJumped)).toBe(false)
    const gone = goneFor(
      seen.map(({ head }) => head),
      screen
    )
    expect(gone).toBeLessThan(LONGEST)
    expect(most(seen.map(({ step }) => step))).toBeLessThan(90)
  })

  test.each([
    -90, -300, -800, -1500, 90, 300, 800, 1500,
  ])('read at %d px/s, he is never gone for long', (pace) => {
    for (const screen of [SCREEN, PHONE]) {
      const from = pace > 0 ? FAR : FAR + 15_000
      const world = worldAt(from, { screen })
      const seen = flick(world, from, [[pace * 8, 8]], 0)
      const gone = goneFor(
        seen.map(({ head }) => head),
        screen
      )
      expect(gone).toBeLessThan(LONGEST)
      expect(seen.some(({ hasJumped }) => hasJumped)).toBe(false)
    }
  })

  test('a slow reader gets the same flight as ever: no dive at all', () => {
    for (const pace of [90, 300, 450, -90, -300, -450]) {
      const world = worldAt(FAR + 8000)
      const seen = flick(world, FAR + 8000, [[pace * 3, 3]], 0)
      expect(seen.some(({ isDiving }) => isDiving)).toBe(false)
      expect(world.flight.diveBlend).toBeLessThan(0.01)
    }
  })

  test('a flick back over the fall takes it home inside the window', () => {
    const from = AFTER + 800
    const seen = flick(worldAt(from), from, [[-9000, 0.3]], 4)
    expect(goneFor(seen.map(({ head }) => head))).toBeLessThan(LONGEST)
    expect(most(seen.map(({ step }) => step))).toBeLessThan(90)
    const beats = seen.map(({ beat }) => beat)
    expect([...new Set(beats)]).toEqual(['fly', 'home', 'scene', 'swim'])
    expect(seen.some(({ hasJumped }) => hasJumped)).toBe(false)
  })
})

/** Radius of the tightest bend in the front half of the body, in pixels. */
function tightestOf(line: readonly Point[]): number {
  let least = Number.POSITIVE_INFINITY
  const reach = 3
  for (let i = reach; i < line.length / 2; i++) {
    const a = line[i - reach]
    const b = line[i]
    const c = line[i + reach]
    if (!(a && b && c)) continue
    const turn = Math.abs(
      turnBetween(
        Math.atan2(b.y - a.y, b.x - a.x),
        Math.atan2(c.y - b.y, c.x - b.x)
      )
    )
    const far = (lengthOf([a, b]) + lengthOf([b, c])) / 2
    least = Math.min(least, far / Math.max(turn, 1e-6))
  }
  return least
}

describe('the koi and the half dragon at a hard flick', () => {
  const cases = [
    ['the quiet top', 1500],
    ['the river', 5000],
    ['just before the fall', 8800],
    ['the foot of the fall', SPAN.start + 400],
    ['the climb', SPAN.start + 2200],
    ['the change', SPAN.start + 3600],
    ['the coil', SPAN.start + 5000],
  ] as const

  test.each(
    cases.flatMap(([name, from]) => [
      [name, from, 2000] as const,
      [name, from, -2000] as const,
      [name, from, 500] as const,
      [name, from, -500] as const,
    ])
  )('%s, at %d, %d px', (_, from, pixels) => {
    const world = worldAt(from)
    const seen = flick(world, from, [[pixels, 0.25]], 1.2)
    /** To the sides it wanders as it likes, in quiet water. */
    expect(least(seen.map(({ head }) => inside(head)))).toBeGreaterThan(0)
    const high = seen.map(({ head }) =>
      Math.min(head.y, SCREEN.height - head.y)
    )
    expect(least(high)).toBeGreaterThan(40)
    expect(most(seen.map(({ step }) => step))).toBeLessThan(90)
    expect(
      seen.some(({ hasJumped, beat }) => hasJumped && beat !== 'swim')
    ).toBe(false)
    const goal = Math.max(
      0,
      Math.min(1, (from + pixels - SPAN.start) / SPAN.travel)
    )
    for (const { since, at, beat } of seen) {
      if (since < 0.6 || beat !== 'scene') continue
      expect(Math.abs(at - goal)).toBeLessThan(0.02)
    }
  })

  test('the koi keeps its nose against the water in a flick', () => {
    const seen: number[] = []
    const world = worldAt(5000)
    let scroll = 5000
    for (let i = 0; i < 75; i++) {
      if (i < 15) scroll += 2000 / 15
      world.tick(scroll)
      seen.push(Math.abs(turnBetween(-Math.PI / 2, world.mainAnimal.heading)))
    }
    expect(most(seen)).toBeLessThan(1.3)
  })
})

describe('the lag behind the window', () => {
  test('nothing is lost, and it is never more than allowed', () => {
    const lag = new WindowLag()
    let window = 0
    let gone = 0
    for (let i = 0; i < 200; i++) {
      const moved = i < 20 ? 300 : 0
      window += moved
      gone += lag.follow(moved, 140)
      expect(window - gone).toBeLessThanOrEqual(140 + 1e-6)
    }
    expect(gone).toBeCloseTo(window, 3)
  })
})

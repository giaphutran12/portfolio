import { describe, expect, test } from 'bun:test'
import { Program } from './gl'
import { dropMark, FINGER, KOI, wakeOf } from './hand'
import { BRIGHTEST, LINE } from './light'
import { Finger, type Piece, type Point, shareOut } from './stroke'
import { pullFor, rowsFor, STEP } from './surface'

const lengthOf = (path: readonly Piece[]) =>
  path.reduce(
    (sum, { from, to }) => sum + Math.hypot(to.x - from.x, to.y - from.y),
    0
  )

/** Largest gap between the end of a piece and the start of the next. */
const gapOf = (path: readonly Piece[]) =>
  Math.max(
    0,
    ...path.slice(1).map(({ from }, i) => {
      const { to } = path[i] ?? { to: from }
      return Math.hypot(from.x - to.x, from.y - to.y)
    })
  )

const circle = (count: number): Point[] =>
  Array.from({ length: count + 1 }, (_, i) => {
    const turn = (i / count) * Math.PI * 2
    return { x: 300 + 150 * Math.cos(turn), y: 300 + 150 * Math.sin(turn) }
  })

const traced = (points: readonly Point[]) => {
  const finger = new Finger()
  for (const point of points) finger.moveTo(point)
  return finger
}

describe('the path of a finger', () => {
  test('has no gaps and ends at the finger, however fast it went', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 400, y: 30 },
      { x: 900, y: 500 },
      { x: 880, y: 90 },
    ]
    const path = traced(points).take(1 / 60)
    expect(gapOf(path)).toBeLessThan(1e-6)
    expect(path[0]?.from).toEqual({ x: 0, y: 0 })
    expect(path.at(-1)?.to).toEqual({ x: 880, y: 90 })
  })

  test('is round again after a fast circle with few reports', () => {
    const path = traced(circle(16)).take(1 / 60)
    const [, ...afterFirst] = path
    const off = afterFirst
      .slice(4)
      .map(({ to }) => Math.abs(Math.hypot(to.x - 300, to.y - 300) - 150))
    expect(Math.max(...off)).toBeLessThan(2)
  })

  test('starts anew after the finger was lifted', () => {
    const finger = traced([{ x: 10, y: 10 }])
    finger.lift()
    finger.moveTo({ x: 900, y: 700 })
    expect(finger.take(1 / 60)).toEqual([])
  })

  test('slows to rest when nothing is reported', () => {
    const finger = traced([
      { x: 0, y: 0 },
      { x: 30, y: 0 },
    ])
    finger.take(1 / 60)
    expect(finger.speed).toBeGreaterThan(400)
    for (let i = 0; i < 30; i++) finger.take(1 / 60)
    expect(finger.speed).toBe(0)
  })
})

describe('sharing a path out over steps', () => {
  const path = traced(circle(9)).take(1 / 60)

  test('loses nothing and repeats nothing', () => {
    for (const count of [1, 2, 3, 8]) {
      const runs = shareOut(path, count)
      expect(runs).toHaveLength(count)
      expect(lengthOf(runs.flat())).toBeCloseTo(lengthOf(path), 6)
      expect(gapOf(runs.flat())).toBeLessThan(1e-6)
      for (const run of runs) {
        expect(lengthOf(run)).toBeCloseTo(lengthOf(path) / count, 5)
      }
    }
  })

  test('gives empty runs for a finger that did not move', () => {
    expect(shareOut([], 3)).toEqual([[], [], []])
  })
})

describe('what a touch does', () => {
  const run = [{ from: { x: 0, y: 0 }, to: { x: 6, y: 0 } }]
  const at = { clock: 0, height: 900, touch: FINGER }

  test('nothing at all while it rests', () => {
    const { press, stir, ink } = wakeOf([], { ...at, speed: 0 })
    expect([...press, ...stir, ...ink]).toEqual([])
  })

  test('stirs up more the faster it goes', () => {
    const inkAt = (speed: number) =>
      wakeOf(run, { ...at, speed }).ink[0]?.one ?? 0
    expect(inkAt(1200)).toBeGreaterThan(2 * inkAt(150))
  })

  test('is smaller for a koi than for a finger', () => {
    const pushOf = (touch: typeof FINGER) =>
      wakeOf(run, { ...at, speed: 300, touch }).press[0]?.one ?? 0
    expect(pushOf(KOI)).toBeLessThan(pushOf(FINGER))
    expect(pushOf(KOI)).toBeGreaterThan(0)
  })

  test('has the same push in one piece or in several', () => {
    const halves = [
      { from: { x: 0, y: 0 }, to: { x: 2, y: 0 } },
      { from: { x: 2, y: 0 }, to: { x: 6, y: 0 } },
    ]
    const total = (pieces: Piece[]) =>
      wakeOf(pieces, { ...at, speed: 300 }).press.reduce(
        (sum, { one }) => sum + one,
        0
      )
    expect(total(halves)).toBeCloseTo(total(run), 9)
  })

  test('a drop dies out within a second', () => {
    const push = ({ one }: { one: number }) => Math.abs(one)
    const drop = (age: number) => push(dropMark({ x: 0, y: 0 }, age, 1))
    expect(drop(0.69)).toBeLessThan(drop(0) * 0.03)
  })
})

describe('the surface', () => {
  test('never blows up, on any screen', () => {
    for (let height = 320; height <= 2400; height += 40) {
      expect(pullFor(height / rowsFor(height))).toBeLessThan(0.5)
      expect(pullFor(height / rowsFor(height, true))).toBeLessThan(0.5)
    }
  })

  test('has 256 to 384 rows on a laptop', () => {
    for (const height of [720, 900, 1080, 1440]) {
      expect(rowsFor(height)).toBeGreaterThanOrEqual(256)
      expect(rowsFor(height)).toBeLessThanOrEqual(384)
    }
    expect(STEP).toBe(1 / 120)
  })
})

test('cream words stay readable over the brightest ripple', () => {
  const light = (channel: number) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  const of = (r: number, g: number, b: number) =>
    0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b)
  const words = of(0xe8 / 255, 0xe3 / 255, 0xd9 / 255)
  const water = of(BRIGHTEST, BRIGHTEST, BRIGHTEST)
  expect((words + 0.05) / (water + 0.05)).toBeGreaterThanOrEqual(4.5)
  const line = of(LINE, LINE, LINE)
  expect((words + 0.05) / (line + 0.05)).toBeGreaterThanOrEqual(3)
})

describe('compiling', () => {
  const LINK_STATUS = 2
  const COMPLETION_STATUS = 0x91b1

  /** Just enough of a graphics card to see what it is asked, and when. */
  const fakeCard = (canTell: boolean) => {
    const asked: number[] = []
    const card = { isDone: false, isGood: true }
    const nothing = () => ({})
    const gl = {
      LINK_STATUS,
      getExtension: () => (canTell ? {} : null),
      getProgramParameter: (_: unknown, name: number) => {
        asked.push(name)
        return name === LINK_STATUS ? card.isGood : card.isDone
      },
      getAttachedShaders: () => [{}],
      getShaderInfoLog: () => 'a typo',
      createShader: nothing,
      shaderSource: nothing,
      compileShader: nothing,
      createProgram: nothing,
      attachShader: nothing,
      linkProgram: nothing,
    } as unknown as WebGL2RenderingContext
    return { asked, card, program: new Program(gl, '', '') }
  }

  test('never asks how linking went before it is done', () => {
    const { asked, card, program } = fakeCard(true)
    expect(program.isReady()).toBe(false)
    expect(program.isReady()).toBe(false)
    expect(asked).not.toContain(LINK_STATUS)
    card.isDone = true
    expect(program.isReady()).toBe(true)
    expect(asked).toEqual([
      COMPLETION_STATUS,
      COMPLETION_STATUS,
      COMPLETION_STATUS,
      LINK_STATUS,
    ])
  })

  test('waits a while where the browser cannot tell', () => {
    const { asked, program } = fakeCard(false)
    for (let look = 0; look < 8; look++) expect(program.isReady()).toBe(false)
    expect(asked).toEqual([])
    expect(program.isReady()).toBe(true)
  })

  test('says what is wrong with a broken shader', () => {
    const { card, program } = fakeCard(true)
    card.isDone = true
    card.isGood = false
    expect(() => program.isReady()).toThrow('a typo')
  })
})

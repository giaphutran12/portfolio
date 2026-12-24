import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { Field } from './field'
import type { FieldSize } from './messages'

const FRAME_MS = 1000 / 60
const QUICK_FRAME_MS = 1000 / 144
const DESKTOP: FieldSize = { width: 1440, height: 810, ratio: 1.5, bar: 68 }
const PHONE: FieldSize = { width: 360, height: 780, ratio: 1.5, bar: 68 }

const rounded = (value: number) =>
  Math.abs(value) < 1e-6 ? 0 : Number(value.toPrecision(6))
const sumOf = (values: Iterable<number>) => {
  let sum = 0
  for (const value of values) sum += value
  return sum
}

/** A graphics card that draws nothing and adds up all it is asked to draw. */
class Ledger {
  private entries = new Map<string, Map<string, number>>()

  add(what: string, values: Iterable<[string, number]>) {
    const sums = this.entries.get(what) ?? new Map<string, number>()
    for (const [name, value] of [['times', 1] as const, ...values]) {
      sums.set(name, (sums.get(name) ?? 0) + value)
    }
    this.entries.set(what, sums)
  }

  close() {
    const lines = [...this.entries].map(([what, sums]) => {
      const list = [...sums].map(([name, sum]) => `${name} ${rounded(sum)}`)
      return `${what}: ${list.sort().join(', ')}`
    })
    this.entries.clear()
    return lines.sort()
  }
}

const BRUSH_CORNERS = 4
const FLOATS_PER_MARK = 8
/** A smooth strip needs four points, and strips share all but one of them. */
const SHARED_POINTS = 3

/** x and y of every point, whatever else is stored with them. */
const placesOf = (vertices: Float32Array, points: number) => {
  const stride = vertices.length / points
  return vertices.filter((_, index) => index % stride < 2)
}

const fakeCard = (canvas: object, ledger: Ledger) => {
  let uniforms = new Map<string, number>()
  let textures: string[] = []
  let uploaded = new Float32Array(0)
  let area = ''
  const what = () => `${[...textures].sort().join(' ') || 'nothing'} on ${area}`
  const card: Record<string, unknown> = {
    canvas,
    getExtension: () => ({ loseContext: () => undefined }),
    getUniformLocation: (_: unknown, name: string) => name,
    useProgram: () => {
      uniforms = new Map()
      textures = []
    },
    uniform1i: (name: string, unit: number) => {
      textures[unit] = name
    },
    uniform1f: (name: string, value: number) => uniforms.set(name, value),
    uniform2fv: (name: string, values: number[]) =>
      uniforms.set(name, sumOf(values)),
    bufferData: (_: unknown, data: Float32Array | number) => {
      if (typeof data !== 'number') uploaded = data.slice()
    },
    bufferSubData: (_: unknown, __: number, data: Float32Array) => {
      uploaded = data.slice()
    },
    viewport: (_: number, __: number, width: number, height: number) => {
      area = `${width}x${height}`
    },
    drawArrays: () => ledger.add(what(), uniforms),
    drawArraysInstanced: (
      _: unknown,
      __: number,
      corners: number,
      count: number
    ) => {
      const shapes =
        corners === BRUSH_CORNERS
          ? uploaded.subarray(0, count * FLOATS_PER_MARK)
          : placesOf(uploaded, count + SHARED_POINTS)
      ledger.add(`strips of ${what()}`, [
        ...uniforms,
        ['shapes', sumOf(shapes)],
      ])
    },
  }
  return new Proxy(card, {
    get: (known, name: string) => {
      if (name in known) return known[name]
      if (name === 'then') return undefined
      return name === name.toUpperCase() ? name : () => ({})
    },
  })
}

const fakePaper = (canvas: object, ledger: Ledger) => {
  const counted =
    (what: string) =>
    (...values: number[]) =>
      ledger.add(what, [['sum', sumOf(values)]])
  return {
    canvas,
    setTransform: counted('setTransform'),
    clearRect: counted('clearRect'),
    beginPath: counted('beginPath'),
    moveTo: counted('moveTo'),
    quadraticCurveTo: counted('quadraticCurveTo'),
    stroke: counted('stroke'),
  }
}

let now = 0
let nextFrame: ((at: number) => void) | null = null
let ledger = new Ledger()
let hasCard = true

class FakeCanvas {
  width = 1
  height = 1
  addEventListener() {
    return undefined
  }
  getContext(kind: string) {
    if (kind === '2d') return fakePaper(this, ledger)
    return hasCard ? fakeCard(this, ledger) : null
  }
}

const real = {
  OffscreenCanvas: globalThis.OffscreenCanvas,
  requestAnimationFrame: globalThis.requestAnimationFrame,
  cancelAnimationFrame: globalThis.cancelAnimationFrame,
}

let spies: { mockRestore: () => void }[] = []

beforeAll(() => {
  Object.assign(globalThis, {
    OffscreenCanvas: FakeCanvas,
    requestAnimationFrame: (run: (at: number) => void) => {
      nextFrame = run
      return 1
    },
    cancelAnimationFrame: () => {
      nextFrame = null
    },
  })
  spies = [
    spyOn(Math, 'random').mockImplementation(() => 0.42),
    spyOn(performance, 'now').mockImplementation(() => now),
    spyOn(console, 'info').mockImplementation(() => undefined),
  ]
})

afterAll(() => {
  Object.assign(globalThis, real)
  for (const spy of spies) spy.mockRestore()
})

const run = (
  frames: number,
  gap = FRAME_MS,
  before?: (frame: number) => void
) => {
  for (let frame = 0; frame < frames; frame++) {
    before?.(frame)
    now += gap
    const draw = nextFrame
    nextFrame = null
    draw?.(now)
  }
}

const open = async (
  size: FieldSize,
  { isJudged = false, isSmall = false } = {}
) => {
  now = 1000
  nextFrame = null
  ledger = new Ledger()
  const canvas = new OffscreenCanvas(1, 1)
  const field = await Field.on(canvas, { canForce: !isJudged, small: isSmall })
  if (!field) throw new Error('the field did not open')
  field.setMood(0, true)
  field.resize(size)
  return field
}

/** The same visit for every device. Each entry is what one part of it drew. */
const visit = async (size: FieldSize, isSmall: boolean) => {
  const { width, height } = size
  const field = await open(size, { isSmall })
  const parts: Record<string, string[]> = {}
  const close = (name: string) => {
    parts[name] = ledger.close()
  }

  run(40)
  close('the opening drop')

  run(60, FRAME_MS, (frame) => {
    const turn = (frame / 30) * Math.PI * 2
    const far = (Math.min(width, height) / 3) * (0.4 + frame / 60)
    const at = (late: number) => [
      width / 2 + far * Math.cos(turn - late),
      height / 2 + far * Math.sin(turn - late),
    ]
    field.trace([...at(0.1), ...at(0.05), ...at(0)])
  })
  close('a stroke in circles')

  now += 200
  field.trace([width * 0.02, height * 0.02])
  field.drop(width * 0.6, height * 0.4)
  run(30, FRAME_MS, () => field.scroll(24))
  close('a jump, a tap and a scroll')

  run(50, QUICK_FRAME_MS, (frame) =>
    field.setSwimmers([
      { x: width * 0.2 + frame * 3, y: height * 0.5, vx: 7.8, vy: 0.4 },
      { x: width * 0.5, y: height * 2, vx: 7.8, vy: 0.4 },
    ])
  )
  close('a koi')

  run(330)
  close('a resting finger rings, then calm')

  field.leave()
  field.setMood(0.3, true)
  run(20)
  field.setMood(0.7, true)
  field.drop(width * 0.3, height * 0.5)
  run(20)
  field.setMood(1, true)
  run(20)
  close('leaving the top')

  field.setMood(1, false)
  field.drop(1, 1)
  run(10)
  close('hidden')

  field.setMood(0, true)
  field.resize({ ...size, height: height - 60 })
  run(10)
  field.resize({ ...size, width: height, height: width })
  run(10)
  close('an address bar and a turned screen')
  return parts
}

describe.each([
  ['a card', true],
  ['no card', false],
])('the same visit draws the same with %s', (_, isCardThere) => {
  test('on a desktop', async () => {
    hasCard = isCardThere
    expect(await visit(DESKTOP, false)).toMatchSnapshot()
  })

  test('on a phone', async () => {
    hasCard = isCardThere
    expect(await visit(PHONE, true)).toMatchSnapshot()
  })
})

test('a slow device gives up detail level by level', async () => {
  hasCard = true
  const field = await open(DESKTOP, { isJudged: true })
  const levels: string[][] = []
  for (let level = 0; level < 5; level++) {
    ledger.close()
    run(91, 34, () => field.scroll(1))
    levels.push(ledger.close())
  }
  expect(levels).toMatchSnapshot()
})

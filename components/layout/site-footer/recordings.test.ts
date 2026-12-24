import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { ACROSS, at, Cloth, DOWN } from './cloth'
import { Dust, NUMBERS } from './dust'
import { dustPainter } from './dust-paint'
import { FLOORS, placeOf } from './fallen'
import { PetalFall } from './falling'
import { flagPainter } from './flag-paint'
import { flightOf } from './flight'
import { PetalPainter } from './petal-paint'

const FRAME = 1 / 60
const TONES = {
  ink: [0.12, 0.1, 0.07],
  paper: [0.88, 0.85, 0.8],
} as const

/** The boxes of the footer in a window of 1440 x 810 and one of 360 x 780. */
const DESKTOP = {
  screen: 'desktop',
  shape: 'wide',
  dust: { width: 1440, height: 227 },
  petals: { width: 1440, height: 729 },
  flag: { width: 146, height: 225 },
  hang: { x: 226 / 400, y: 40 / 400, height: 256 / 400 },
} as const
const PHONE = {
  screen: 'phone',
  shape: 'tall',
  dust: { width: 389, height: 194 },
  petals: { width: 389, height: 394 },
  flag: { width: 72, height: 79 },
  hang: { x: 211 / 270, y: 29 / 270, height: 172 / 270 },
} as const

function diceOf(seed: number) {
  let state = seed
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return state / 2_147_483_647
  }
}

const rounded = (values: Iterable<number>, digits = 3) =>
  Array.from(values, (value) => Number(value.toFixed(digits)) + 0)

/** Many numbers as four: how many, their sum, their size, and their order. */
function digest(values: ArrayLike<number>) {
  let sum = 0
  let square = 0
  let order = 0
  for (let i = 0; i < values.length; i++) {
    const value = values[i] as number
    sum += value
    square += value * value
    order += value * ((i % 97) + 1)
  }
  return rounded([values.length, sum, square, order / 97], 2)
}

/** Runs frames, and looks after each of these seconds. */
function lookAfter<T>(
  seconds: readonly number[],
  frame: () => void,
  look: () => T
): T[] {
  let done = 0
  return seconds.map((until) => {
    for (; done < Math.round(until / FRAME); done++) frame()
    return look()
  })
}

type Call = (...args: never[]) => unknown

/** WebGL that draws nothing, and remembers what it was told to draw. */
function recordingCanvas(size: { width: number; height: number }) {
  const uniforms: Record<string, number[]> = {}
  const buffers = new Map<number, { data: ArrayLike<number> }>()
  const attributes: Record<string, { data: ArrayLike<number> }> = {}
  const layouts: Record<string, number[]> = {}
  const drawn: unknown[] = []
  let bound = 0
  const record = (count: number, copies: number) => {
    const shown: Record<string, unknown> = { count, copies, ...layouts }
    for (const [name, value] of Object.entries(uniforms)) shown[name] = value
    for (const [name, { data }] of Object.entries(attributes)) {
      shown[`${name}s`] = digest(data)
    }
    drawn.push(shown)
  }
  const known: Record<string, Call> = {
    getUniformLocation: (_: unknown, name: string) => name,
    getAttribLocation: (_: unknown, name: string) => name,
    getProgramParameter: () => true,
    createBuffer: () => ({ data: [] }),
    bindBuffer: (target: number, buffer: { data: ArrayLike<number> }) => {
      bound = target
      buffers.set(target, buffer)
    },
    bufferData: (
      target: number,
      data: Float32Array,
      _: number,
      from = 0,
      length = data.length
    ) => {
      const buffer = buffers.get(target)
      if (buffer) buffer.data = data.slice(from, from + length)
    },
    bufferSubData: (target: number, _: number, data: Float32Array) => {
      const buffer = buffers.get(target)
      if (buffer) buffer.data = data.slice()
    },
    vertexAttribPointer: (
      name: string,
      size: number,
      _: number,
      __: boolean,
      stride: number,
      offset: number
    ) => {
      const buffer = buffers.get(bound)
      if (buffer) attributes[name] = buffer
      layouts[`${name} layout`] = [size, stride || size * 4, offset]
    },
    vertexAttribDivisor: (name: string, copies: number) => {
      if (copies) layouts[`${name} copies`] = [copies]
    },
    drawElements: (_: number, count: number) => record(count, 1),
    drawArraysInstanced: (_: number, __: number, count: number, n: number) =>
      record(count, n),
  }
  const names = new Map<string, number>()
  const gl = new Proxy(
    {},
    {
      get: (_, key: string) => {
        if (known[key]) return known[key]
        if (key.startsWith('uniform')) {
          return (name: string, ...values: (number | number[])[]) => {
            uniforms[name] = rounded(values.flat())
          }
        }
        if (key === key.toUpperCase()) {
          if (!names.has(key)) names.set(key, names.size + 1)
          return names.get(key)
        }
        return () => ({})
      },
    }
  )
  const canvas = { ...size, getContext: () => gl }
  return { canvas: canvas as unknown as HTMLCanvasElement, drawn }
}

/** A pen that draws nothing, and remembers how it stood at every stroke. */
function recordingPen(size: { width: number; height: number }) {
  const strokes: number[] = []
  const settings: Record<string, unknown> = {}
  let moves: number[] = []
  const pen = new Proxy(settings, {
    get: (_, key: string) => {
      if (key === 'stroke' || key === 'fill') {
        const { globalAlpha, lineWidth } = settings
        return () =>
          strokes.push(...moves, Number(globalAlpha), Number(lineWidth))
      }
      return (...values: number[]) => {
        if (key === 'setTransform' || key === 'resetTransform') moves = []
        moves.push(...values)
      }
    },
  })
  const canvas = { ...size, getContext: () => pen }
  return { canvas: canvas as unknown as HTMLCanvasElement, strokes }
}

const globals = globalThis as Record<string, unknown>
const real = {
  random: Math.random,
  Path2D: globals.Path2D,
  getComputedStyle: globals.getComputedStyle,
}

beforeAll(() => {
  globals.Path2D = class {}
  globals.getComputedStyle = () => ({ getPropertyValue: () => '' })
})
afterAll(() => {
  Math.random = real.random
  globals.Path2D = real.Path2D
  globals.getComputedStyle = real.getComputedStyle
})

test('the cloth hangs, blows and falls as it always did', () => {
  const cloth = new Cloth()
  const corners = [at(ACROSS - 1, 0), at(ACROSS - 1, DOWN - 1), at(0, DOWN - 1)]
  const seen = lookAfter(
    [0, 1, 5, 20],
    () => cloth.move(FRAME),
    () => {
      cloth.move(0)
      return {
        corners: corners.map((i) =>
          rounded(cloth.points.slice(i * 3, i * 3 + 3))
        ),
        points: digest(cloth.points),
        normals: digest(cloth.normals),
      }
    }
  )
  expect(seen).toMatchSnapshot()
})

describe.each([DESKTOP, PHONE])('on a $screen', (screen) => {
  test('the dust rises, hops and thins out as it always did', () => {
    const { width, height } = screen.dust
    const dust = new Dust((width / height) * 0.28, diceOf(7))
    const seen = lookAfter(
      [0, 1, 5, 20],
      () => dust.move(FRAME),
      () => ({
        count: dust.count,
        first: rounded(dust.pieces.slice(0, NUMBERS)),
        pieces: digest(dust.pieces.slice(0, dust.count * NUMBERS)),
      })
    )
    expect(seen).toMatchSnapshot()
  })

  test('the petals fall and land as they always did', () => {
    const floor = FLOORS[screen.shape]
    const fall = new PetalFall()
    const seen = lookAfter(
      [0.1, 1, 5, 20],
      () => fall.pass(FRAME, floor.inAir),
      () => {
        const air = fall.air.flatMap(({ petal, since, lasts }) => {
          const { aside, up, lean, lit } = flightOf(
            petal,
            since / lasts,
            floor.drop
          )
          return [petal, aside, up, ...lean, lit]
        })
        const lying = [...fall.lying].flatMap((petal) =>
          Object.values(placeOf(petal, floor))
        )
        return {
          landed: fall.lying.size,
          air: digest(air),
          lying: digest(lying),
        }
      }
    )
    expect(seen).toMatchSnapshot()
  })

  test('the petals are drawn with the same strokes', () => {
    const { canvas, strokes } = recordingPen(screen.petals)
    const painter = PetalPainter.on(canvas)
    const floor = FLOORS[screen.shape]
    for (let petal = 0; petal < 60; petal++) {
      painter?.draw(petal, petal / 60, floor)
      painter?.draw(petal, 1, floor)
    }
    expect({
      first: rounded(strokes.slice(0, 32)),
      all: digest(strokes),
    }).toMatchSnapshot()
  })

  test('the flag is drawn from the same net, cords and colours', () => {
    const { canvas, drawn } = recordingCanvas(screen.flag)
    const painter = flagPainter(canvas, () => screen.hang)
    let waited = 0
    while (!painter?.draw(FRAME, TONES)) waited++
    for (let i = 0; i < 60; i++) painter.draw(FRAME, TONES)
    expect({ waited, last: drawn.at(-1) }).toMatchSnapshot()
  })

  test('the dust is drawn from the same pieces and colours', () => {
    Math.random = diceOf(7)
    const { canvas, drawn } = recordingCanvas(screen.dust)
    const painter = dustPainter(canvas)
    for (let i = 0; i < 60; i++) painter?.draw(FRAME, TONES)
    expect(drawn.at(-1)).toMatchSnapshot()
  })
})

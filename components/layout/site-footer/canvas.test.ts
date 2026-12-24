import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { everyFrame, fitCanvas } from './canvas'

const globals = globalThis as Record<string, unknown>
const real = { ...globals }
let waiting: ((now: number) => void) | null = null

const showPicture = (now: number) => {
  const tick = waiting
  waiting = null
  tick?.(now)
}

beforeEach(() => {
  globals.requestAnimationFrame = (tick: (now: number) => void) => {
    waiting = tick
    return 1
  }
  globals.cancelAnimationFrame = () => {
    waiting = null
  }
  globals.window = { devicePixelRatio: 2 }
})
afterEach(() => {
  waiting = null
  for (const name of [
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'window',
  ]) {
    globals[name] = real[name]
  }
})

describe('the clock of the pictures', () => {
  test('tells the seconds between two pictures, and a long pause as a short one', () => {
    const seen: number[] = []
    everyFrame((seconds) => seen.push(Number(seconds.toFixed(3))))
    const start = performance.now() + 1000
    for (const after of [0, 16, 48, 5000, 5010]) showPicture(start + after)
    expect(seen.slice(1)).toEqual([0.016, 0.032, 0.05, 0.01])
  })

  test('never runs backwards when the first picture began before it', () => {
    const seen: number[] = []
    everyFrame((seconds) => seen.push(seconds))
    showPicture(0)
    expect(seen).toEqual([0])
  })

  test('stops, also from inside a picture', () => {
    let pictures = 0
    const stop = everyFrame(() => {
      pictures++
      stop()
    })
    showPicture(16)
    showPicture(32)
    expect(pictures).toBe(1)
  })
})

describe('the size of a canvas', () => {
  const box = { clientWidth: 1440, clientHeight: 729 } as Element
  const sizeOf = (sharpest: number, widest?: number) => {
    const canvas = { width: 300, height: 150 } as HTMLCanvasElement
    const hasChanged = fitCanvas(canvas, box, sharpest, widest)
    const again = fitCanvas(canvas, box, sharpest, widest)
    const { width, height } = canvas
    return { width, height, hasChanged, again }
  }

  test('is as sharp as the screen, and tells once that it is empty', () => {
    expect(sizeOf(3)).toEqual({
      width: 2880,
      height: 1458,
      hasChanged: true,
      again: false,
    })
  })

  test('stays under the widest picture', () => {
    const { width, height } = sizeOf(2, 2048)
    expect([width, height]).toEqual([2048, 1037])
  })
})

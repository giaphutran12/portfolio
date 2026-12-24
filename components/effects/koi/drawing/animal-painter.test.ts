import { describe, expect, test } from 'bun:test'
import {
  type CardCall,
  openFakeCard,
} from '@/lib/scripts/beast-bench/painter-lock/fake-card'
import {
  loadShape,
  paintMoments,
  RECORDING,
} from '@/lib/scripts/beast-bench/painter-lock/painted-moments'
import { Sheet } from './graphics'
import { packShape } from './packed-shapes'

const ALLOWED_SHARE = 1e-4

const isSame = (now: number, recorded: number) =>
  Math.abs(now - recorded) <= ALLOWED_SHARE * Math.max(1, Math.abs(recorded))

function differences(now: CardCall[], recorded: CardCall[]): string[] {
  return recorded.flatMap(({ what, numbers }, i) => {
    const call = now[i]
    if (call?.what !== what) return [`${i}: ${what} became ${call?.what}`]
    const names = new Set([
      ...Object.keys(numbers),
      ...Object.keys(call.numbers),
    ])
    return [...names]
      .filter((name) => {
        const was = numbers[name] ?? []
        const is = call.numbers[name] ?? []
        return (
          was.length !== is.length ||
          is.some((value, k) => !isSame(value, was[k] ?? 0))
        )
      })
      .map((name) => {
        const is = call.numbers[name]
        return `${i}: ${what}: ${name} was ${numbers[name]}, is ${is}`
      })
  })
}

describe('what the painter tells the graphics card', () => {
  test('is what was recorded, at every moment and size', async () => {
    const painted = await paintMoments()
    const recorded: Record<string, CardCall[]> =
      await Bun.file(RECORDING).json()
    expect(Object.keys(painted)).toEqual(Object.keys(recorded))
    for (const [moment, calls] of Object.entries(painted)) {
      const old = recorded[moment] ?? []
      expect({ moment, count: calls.length }).toEqual({
        moment,
        count: old.length,
      })
      expect({ moment, changed: differences(calls, old) }).toEqual({
        moment,
        changed: [],
      })
    }
  }, 20_000)
})

describe('a sheet of numbers', () => {
  const sentHalfway = (isHeld: boolean) => {
    const { gl } = openFakeCard()
    const sheet = new Sheet(gl, 1, 1)
    sheet.data.set([2, 4, 6, 8])
    sheet.turn()
    sheet.data.set([4, 8, 12, 16])
    if (isHeld) sheet.hold()
    sheet.send(1, 0.5)
    return [...sheet.mixed]
  }

  test('sends the moment between two ticks', () => {
    expect(sentHalfway(false)).toEqual([3, 6, 9, 12])
  })

  test('sends only the new place after a jump', () => {
    expect(sentHalfway(true)).toEqual([4, 8, 12, 16])
  })
})

describe('a baked shape', () => {
  test.each([
    'head',
    'leg',
  ] as const)('%s is packed into the same bytes again', async (name) => {
    const file = await Bun.file(`public/pond/dragon-${name}.bin`).bytes()
    const packed = packShape(await loadShape(name))
    expect(Bun.hash(packed)).toBe(Bun.hash(Bun.gunzipSync(file)))
  })
})

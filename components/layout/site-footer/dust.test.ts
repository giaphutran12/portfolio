import { describe, expect, test } from 'bun:test'
import { Dust, NUMBERS } from './dust'

function diceOf(seed: number) {
  let state = seed
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return state / 2_147_483_647
  }
}

/** How much dust there is to see, every half second for a minute. */
function minuteOf(wide: number, seed: number) {
  const dust = new Dust(wide, diceOf(seed))
  return Array.from({ length: 120 }, () => {
    for (let i = 0; i < 30; i++) dust.move(1 / 60)
    const { pieces, count } = dust
    let seen = 0
    for (let i = 0; i < count; i++) {
      const [, , long = 0, , broad = 0, strength = 0] = pieces.subarray(
        i * NUMBERS,
        (i + 1) * NUMBERS
      )
      seen += Math.abs(long) * broad * strength
    }
    expect(pieces.subarray(0, count * NUMBERS).every(Number.isFinite)).toBe(
      true
    )
    return seen
  }).sort((a, b) => a - b)
}

describe('the dust', () => {
  test.each([
    ['a desktop', 16 / 9],
    ['a phone', 1320 / 2347],
  ])('on %s it comes in gusts, with quiet between them', (_, wide) => {
    for (const seed of [3, 17, 99]) {
      const seen = minuteOf(wide, seed)
      const at = (share: number) => seen[Math.floor(share * 119)] ?? 0
      expect(at(0.9)).toBeGreaterThan(0.004)
      expect(at(0.9)).toBeGreaterThan(at(0.15) * 6)
    }
  })

  test('no wind, no sand: a grain is only where a gust has been', () => {
    const dust = new Dust(16 / 9, diceOf(5))
    for (let i = 0; i < 1200; i++) dust.move(1 / 60)
    expect(dust.wind.at(1e6, 0.5)).toBe(0)
    const winds = Array.from({ length: 50 }, (_, i) =>
      dust.wind.at(i / 28, 0.5)
    )
    expect(Math.max(...winds)).toBeLessThanOrEqual(1.05)
  })
})

import { describe, expect, test } from 'bun:test'
import { climb, ESCAPES_AT, LEAST_MS, MOST_MS, shareOf } from './climb'

const FRAME = 1000 / 60

/** Runs the count and gives every number it showed, one for each frame. */
function run(readyAt: (age: number) => number, step = FRAME) {
  const seen = [0]
  let age = 0
  while ((seen.at(-1) ?? 1) < 1) {
    age += step
    seen.push(
      climb({ shown: seen.at(-1) ?? 0, ready: readyAt(age), age, step })
    )
  }
  return { seen, age }
}

describe('the opening', () => {
  test('is full only when everything is here', () => {
    expect(shareOf({ fonts: 1, pictures: 1, koi: 1 })).toBeCloseTo(1)
    expect(shareOf({ fonts: 1, pictures: 1, koi: 0 })).toBeLessThan(0.6)
  })

  test('takes its time even when everything was ready at once', () => {
    const { age } = run(() => 1)
    expect(age).toBeGreaterThanOrEqual(LEAST_MS)
    expect(age).toBeLessThan(LEAST_MS + 1200)
  })

  test('opens in time when nothing arrives, also on a slow machine', () => {
    for (const step of [FRAME, 90, 400]) {
      const { age } = run(() => 0, step)
      expect(age).toBeLessThanOrEqual(MOST_MS + step)
    }
  })

  test('only climbs, without a jump', () => {
    const { seen } = run((age) => {
      if (age < 900) return 0.2
      return age < 3000 ? 0.55 : 1
    })
    for (const [i, share] of seen.entries()) {
      const before = seen[i - 1] ?? 0
      expect(share).toBeGreaterThanOrEqual(before)
      expect(share - before).toBeLessThan(0.02)
    }
  })

  test('lets the koi break away only when everything is here', () => {
    let shown = 0
    for (let age = 0; age < 5000; age += FRAME) {
      shown = climb({ shown, ready: 0.99, age, step: FRAME })
    }
    expect(shown).toBeLessThan(ESCAPES_AT)
  })

  test('waits for what is really missing', () => {
    let shown = 0
    for (let age = 0; age < 5000; age += FRAME) {
      shown = climb({ shown, ready: 0.55, age, step: FRAME })
    }
    expect(shown).toBeCloseTo(0.55)
  })
})

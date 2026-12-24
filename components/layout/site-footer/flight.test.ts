import { describe, expect, test } from 'bun:test'
import { flightOf, lastsFor } from './flight'

const DROP = 0.3
const PETALS = Array.from({ length: 200 }, (_, i) => i)

describe('the way down of a petal', () => {
  test('ends exactly as the petal will lie', () => {
    for (const petal of PETALS) {
      const { aside, up, lean, lit } = flightOf(petal, 1, DROP)
      expect(aside).toBeCloseTo(0, 12)
      expect(up).toBeCloseTo(0, 12)
      expect(lean).toEqual([1, 0, 0, 1])
      expect(lit).toBe(1)
    }
  })

  test('begins high up, in the dark', () => {
    for (const petal of PETALS) {
      expect(flightOf(petal, 0, DROP).up).toBeCloseTo(DROP, 12)
      expect(flightOf(petal, 0, DROP).lit).toBe(0)
    }
  })

  test('never goes up again, never jumps, and comes to rest softly', () => {
    const step = 1 / 400
    for (const petal of PETALS) {
      const way = Array.from({ length: 401 }, (_, i) =>
        flightOf(petal, i * step, DROP)
      )
      const moves = way.slice(1).map((now, i) => {
        const before = way[i] ?? now
        expect(now.up).toBeLessThanOrEqual(before.up)
        return Math.hypot(now.up - before.up, now.aside - before.aside)
      })
      expect(Math.max(...moves)).toBeLessThan(DROP * step * 4)
      expect(moves.at(-1)).toBeLessThan((moves[200] ?? 0) / 20)
    }
  })

  test('takes a few seconds', () => {
    for (const petal of PETALS) {
      expect(lastsFor(petal)).toBeGreaterThan(5)
      expect(lastsFor(petal)).toBeLessThan(9)
    }
  })
})

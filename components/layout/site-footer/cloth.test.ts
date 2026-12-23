import { describe, expect, test } from 'bun:test'
import { ACROSS, Cloth, DOWN } from './cloth'

const spots = (cloth: Cloth) =>
  Array.from({ length: cloth.points.length / 3 }, (_, i) =>
    Array.from(cloth.points.slice(i * 3, i * 3 + 3))
  )

const isPole = (_: unknown, i: number) => i % ACROSS === 0

describe('the flag', () => {
  test('stays on its pole, keeps its size, and never hangs still', () => {
    const cloth = new Cloth()
    const pole = spots(cloth).filter(isPole)
    let before = spots(cloth)
    for (let second = 0; second < 8; second++) {
      for (let i = 0; i < 60; i++) cloth.move(1 / 60)
      const now = spots(cloth)
      expect(now.every((spot) => spot.every(Number.isFinite))).toBe(true)
      expect(now.filter(isPole)).toEqual(pole)
      expect(Math.max(...now.flat().map(Math.abs))).toBeLessThan(1.6)
      const moved = now.map((spot, i) =>
        Math.hypot(...spot.map((v, k) => v - (before[i]?.[k] ?? 0)))
      )
      expect(Math.max(...moved)).toBeGreaterThan(0.05)
      const strays = Array.from(cloth.points, (v, i) =>
        Math.abs(v - (cloth.usual[i] ?? 0))
      )
      expect(Math.max(...strays)).toBeLessThan(0.75)
      before = now
    }
    expect(before).toHaveLength(ACROSS * DOWN)
  })

  test('billows at the lower end of the pole as well', () => {
    const cloth = new Cloth()
    const corner = ((DOWN - 1) * ACROSS + 5) * 3 + 2
    const seen: number[] = []
    for (let i = 0; i < 600; i++) {
      cloth.move(1 / 60)
      seen.push(cloth.points[corner] ?? 0)
    }
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.12)
  })
})

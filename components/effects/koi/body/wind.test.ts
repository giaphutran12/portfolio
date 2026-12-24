import { describe, expect, test } from 'bun:test'
import type { Point } from '@/components/effects/koi/shared/numbers'
import { WindField } from './wind'

const LAPTOP = { width: 1440, height: 810, top: 5000 }
const PHONE = { width: 360, height: 780, top: 5000 }
const speedAt = (air: WindField, x: number, y: number) => {
  const { x: u, y: v } = air.at(x, y, { x: 0, y: 0 })
  return Math.hypot(u, v)
}

/** A wall across the middle of the window. */
const wallIn = ({ width, height, top }: typeof LAPTOP) =>
  Array.from({ length: 40 }, (_, i) => ({
    x: width * 0.4,
    y: top + height * (0.3 + (i / 39) * 0.4),
    solid: 1,
  }))

describe('the wind', () => {
  for (const sky of [LAPTOP, PHONE]) {
    test(`blows on and on at ${sky.width}, never the same, never wild`, () => {
      const air = new WindField()
      air.over(sky)
      const seen: Point[] = []
      for (let i = 0; i < 60 * 30; i++) {
        air.step(1 / 60, wallIn(sky))
        if (i % 30 === 0) {
          seen.push(
            air.at(sky.width * 0.8, sky.top + sky.height / 2, { x: 0, y: 0 })
          )
        }
      }
      const all = seen.flatMap(({ x, y }) => [x, y])
      expect(all.every(Number.isFinite)).toBe(true)
      expect(Math.max(...all.map(Math.abs))).toBeLessThan(3)
      const ups = seen.map(({ y }) => y)
      expect(Math.max(...ups) - Math.min(...ups)).toBeGreaterThan(0.2)
    })

    test(`goes around a body at ${sky.width}`, () => {
      const air = new WindField()
      air.over(sky)
      let behind = 0
      let beside = 0
      for (let i = 0; i < 60 * 12; i++) {
        air.step(1 / 60, wallIn(sky))
        if (i < 240) continue
        const x = sky.width * 0.4
        behind += speedAt(air, x, sky.top + sky.height * 0.5)
        beside += speedAt(air, x, sky.top + sky.height * 0.85)
      }
      expect(behind).toBeLessThan(beside * 0.6)
    })
  }

  test('is quiet before it knows its window', () => {
    expect(speedAt(new WindField(), 10, 10)).toBe(0)
  })
})

import { describe, expect, test } from 'bun:test'
import { AnimalBody } from '@/components/effects/koi/body/animal-body'
import { TICK } from '@/components/effects/koi/shared/clock'

import { bodySpots, ROWS, SPOTS, writeTubes } from './lens-tubes'

/** A figure laid out straight, its head to the right, moved on by `by`. */
function straight(by = 0): AnimalBody {
  const figure = new AnimalBody(3, 1)
  const gap = figure.length / (figure.spine.length - 1)
  for (const [i, spot] of figure.spine.entries()) {
    Object.assign(spot, { x: 900 + by - i * gap, y: 400, z: 0, perspective: 1 })
  }
  figure.follow(TICK, {
    heading: 0,
    lift: 0,
    jaw: 0,
    spread: 0.5,
    steer: 0,
    pace: 0,
    rush: 0,
  })
  return figure
}

const sheet = () => ({
  data: new Float32Array(SPOTS * 4 * ROWS * 4),
  width: SPOTS,
})

describe('a body as a lens', () => {
  test('is one tube from before the snout to the tail, with no gap in it', () => {
    const spots = bodySpots(straight())
    expect(spots).toHaveLength(SPOTS)
    expect(spots[0]?.half).toBeCloseTo(0)
    for (let i = 1; i < spots.length; i++) {
      const last = spots[i - 1]
      const spot = spots[i]
      if (!(last && spot)) continue
      expect(spot.x).toBeLessThan(last.x)
      expect(last.x - spot.x).toBeLessThan(16)
      expect(Math.abs(spot.half - last.half)).toBeLessThan(9)
    }
  })

  test('its skin slides as fast as it swims, and not at all when it is new', () => {
    const first = sheet()
    writeTubes(first, first.data.slice(), [straight()], 4, true)
    const slideOf = ({ data }: { data: Float32Array }) =>
      data[(SPOTS + 50) * 4] ?? 0
    expect(slideOf(first)).toBe(0)
    let before = first.data
    let last = first
    for (let i = 1; i <= 60; i++) {
      last = sheet()
      writeTubes(last, before, [straight(i * 5)], 4, false)
      before = last.data
    }
    expect(slideOf(last)).toBeGreaterThan(290)
    expect(slideOf(last)).toBeLessThan(310)
  })

  test('there is never more in the sheet than it has room for', () => {
    const full = { data: new Float32Array(SPOTS * 2 * ROWS * 4), width: SPOTS }
    const many = [straight(), straight(20), straight(40)]
    const { bodies, all } = writeTubes(full, full.data.slice(), many, 2, true)
    expect(bodies).toBe(2)
    expect(all).toBe(2)
  })
})

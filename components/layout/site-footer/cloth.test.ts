import { describe, expect, test } from 'bun:test'
import { ACROSS, at, Cloth, DOWN, LENGTH, TIED } from './cloth'

type Spot = [number, number, number]

const spotOf = ({ points }: Cloth, point: number) =>
  Array.from(points.slice(point * 3, point * 3 + 3)) as Spot

const apart = (a: Spot, b: Spot) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const LOOSE = {
  'top of the free end': at(ACROSS - 1, 0),
  'bottom of the free end': at(ACROSS - 1, DOWN - 1),
  'bottom at the pole': at(0, DOWN - 1),
}

/** The longest thread, as a share of how long it is at rest. */
function mostStretched(cloth: Cloth): number {
  const wide = LENGTH / (ACROSS - 1)
  const high = 1 / (DOWN - 1)
  let most = 0
  for (let down = 0; down < DOWN; down++) {
    for (let across = 0; across < ACROSS; across++) {
      const here = spotOf(cloth, at(across, down))
      if (across + 1 < ACROSS) {
        const next = spotOf(cloth, at(across + 1, down))
        most = Math.max(most, apart(here, next) / wide)
      }
      if (down + 1 < DOWN) {
        const next = spotOf(cloth, at(across, down + 1))
        most = Math.max(most, apart(here, next) / high)
      }
    }
  }
  return most
}

function blow(cloth: Cloth, seconds: number, look: () => void) {
  for (let i = 0; i < seconds * 60; i++) {
    cloth.move(1 / 60)
    look()
  }
}

describe('the flag', () => {
  test('all three loose corners fly, and the ties hold', () => {
    const cloth = new Cloth()
    cloth.move(0)
    const ties = TIED.map((down) => spotOf(cloth, at(0, down)))
    const seen = Object.values(LOOSE).map((point) => ({
      point,
      spots: [] as Spot[],
    }))
    blow(cloth, 20, () => {
      for (const { point, spots } of seen) spots.push(spotOf(cloth, point))
    })
    expect(TIED.map((down) => spotOf(cloth, at(0, down)))).toEqual(ties)
    const travel = seen.map(({ spots }) =>
      Math.max(...spots.map((spot) => apart(spot, spots[0] as Spot)))
    )
    expect(travel[0]).toBeGreaterThan(0.4)
    expect(travel[1]).toBeGreaterThan(0.4)
    expect(travel[2]).toBeGreaterThan(0.15)
  })

  test('the corner at the pole swings away and falls back', () => {
    const cloth = new Cloth()
    const away: number[] = []
    blow(cloth, 20, () =>
      away.push(-spotOf(cloth, LOOSE['bottom at the pole'])[0])
    )
    expect(Math.max(...away)).toBeGreaterThan(0.12)
    expect(Math.min(...away)).toBeLessThan(0.02)
  })

  test('is linen for ten minutes, not rubber', () => {
    const cloth = new Cloth()
    let most = 0
    let furthest = 0
    let frame = 0
    blow(cloth, 600, () => {
      if (frame++ % 30 > 0) return
      most = Math.max(most, mostStretched(cloth))
      furthest = Math.max(furthest, ...cloth.points.map(Math.abs))
    })
    expect(cloth.points.every(Number.isFinite)).toBe(true)
    expect(most).toBeLessThan(1.08)
    expect(furthest).toBeLessThan(1.5)
  }, 120_000)

  test('a tab that slept for five seconds goes on where it was', () => {
    const cloth = new Cloth()
    blow(cloth, 3, () => undefined)
    const corner = LOOSE['bottom of the free end']
    const before = spotOf(cloth, corner)
    cloth.move(5)
    expect(apart(before, spotOf(cloth, corner))).toBeLessThan(0.3)
    expect(mostStretched(cloth)).toBeLessThan(1.08)
  })
})

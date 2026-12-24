import { describe, expect, test } from 'bun:test'
import type { Point } from '@/components/effects/koi/shared/numbers'
import {
  BELOW_THE_FALL_PX,
  COMPUTER,
  PHONE,
  type Screen,
  visitAt,
} from './page'
import { averageRearBend, rearBendOf } from './rear-bend'

const POINTS = 161

const arcTurning = (degrees: number): Point[] =>
  Array.from({ length: POINTS }, (_, i) => {
    const angle = (i / (POINTS - 1)) * degrees * (Math.PI / 180)
    return { x: Math.sin(angle) * 500, y: Math.cos(angle) * 500 }
  })

function restingFlight(screen: Screen, seconds: number) {
  const { world } = visitAt(screen, BELOW_THE_FALL_PX)
  const bends = []
  for (let tick = 0; tick < seconds * 60; tick++) {
    world.tick(BELOW_THE_FALL_PX)
    bends.push(rearBendOf(world.mainAnimal.animalBody.spine))
  }
  return averageRearBend(bends)
}

describe('the bend of the rear 45% of the body', () => {
  test('a straight body has none', () => {
    const line = Array.from({ length: POINTS }, (_, i) => ({ x: i * 5, y: 0 }))
    const { totalTurnDegrees, chordOverArc, isNearlyStraight } =
      rearBendOf(line)
    expect(totalTurnDegrees).toBe(0)
    expect(chordOverArc).toBeCloseTo(1, 6)
    expect(isNearlyStraight).toBe(true)
  })

  test('a body on an arc of 200 degrees turns about 90 in its rear', () => {
    const { totalTurnDegrees, isNearlyStraight } = rearBendOf(arcTurning(200))
    expect(totalTurnDegrees).toBeCloseTo(90, -1)
    expect(isNearlyStraight).toBe(false)
  })

  test.each([COMPUTER, PHONE])('it can be read from a flight', (screen) => {
    const { degrees, nearlyStraightShare } = restingFlight(screen, 10)
    expect(degrees).toBeGreaterThan(0)
    expect(nearlyStraightShare).toBeLessThanOrEqual(1)
  })
})

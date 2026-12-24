import { describe, expect, test } from 'bun:test'
import { countFallen, FLOORS, nextPetal, placeOf } from './fallen'

describe.each(['wide', 'tall'] as const)('the %s floor', (shape) => {
  const floor = FLOORS[shape]
  const petals = Array.from({ length: floor.most }, (_, i) => placeOf(i, floor))

  test('a petal lies where it lay before', () => {
    expect(placeOf(117, floor)).toEqual(placeOf(117, floor))
  })

  test('all of them lie on the stones, and none on Saladin', () => {
    const { man, wall } = floor
    for (const { x, y } of petals) {
      expect(y).toBeGreaterThan(wall.deep - wall.steep * x)
      expect(y).toBeGreaterThanOrEqual(floor.begins)
      expect(y).toBeLessThanOrEqual(1)
      expect(x > man.left && x < man.right && y < man.feet).toBe(false)
    }
  })

  test('the far ones are smaller and darker than those by the cross', () => {
    const mean = (all: typeof petals, key: 'size' | 'light') =>
      all.reduce((sum, petal) => sum + petal[key], 0) / all.length
    const far = petals.filter(({ y }) => y < 0.25)
    const near = petals.filter(({ y }) => y > 0.4 && y < 0.7)
    expect(mean(far, 'size')).toBeLessThan(mean(near, 'size') / 1.5)
    expect(mean(far, 'light')).toBeLessThan(mean(near, 'light'))
  })
})

test('an hour fills the floor, and what fell stays counted', () => {
  expect(countFallen(60, FLOORS.wide)).toBe(56)
  expect(nextPetal()).toBe(56)
  expect(countFallen(60, FLOORS.wide)).toBe(57)
  expect(countFallen(3600, FLOORS.wide)).toBe(FLOORS.wide.most)
})

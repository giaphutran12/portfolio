import { describe, expect, test } from 'bun:test'
import { FAR_END, FLOORS, PETALS, placeOf } from './fallen'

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
      expect(y).toBeGreaterThanOrEqual(FAR_END)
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

test('the first petal falls again onto the place where it lies', () => {
  for (const floor of [FLOORS.wide, FLOORS.tall]) {
    expect(PETALS % floor.most).toBe(0)
    expect(placeOf(PETALS + 5, floor)).toEqual(placeOf(5, floor))
  }
})

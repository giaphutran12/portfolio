import { describe, expect, test } from 'bun:test'
import { FLOORS, PETALS, placeOf } from './fallen'
import { petalFall } from './falling'

const TICK = 0.05

function run(
  fall: ReturnType<typeof petalFall>,
  seconds: number,
  inAir: number
) {
  const landed: number[] = []
  for (let i = 0; i < Math.round(seconds / TICK); i++) {
    landed.push(...fall.pass(TICK, inAir))
  }
  return landed
}

describe.each([
  'wide',
  'tall',
] as const)('petals over the %s floor', (shape) => {
  const { inAir } = FLOORS[shape]

  test('the floor is empty at first, and only what landed lies on it', () => {
    const fall = petalFall()
    expect(fall.lying.size).toBe(0)
    const landed = run(fall, 60, inAir)
    expect([...fall.lying]).toEqual(landed)
    expect(landed.length).toBeGreaterThan(inAir * 5)
  })

  test('a landed petal never moves and never disappears', () => {
    const fall = petalFall()
    const first = run(fall, 20, inAir)
    const places = first.map((petal) => placeOf(petal, FLOORS[shape]))
    run(fall, 3600, inAir)
    for (const petal of first) expect(fall.lying.has(petal)).toBe(true)
    expect(first.map((petal) => placeOf(petal, FLOORS[shape]))).toEqual(places)
  })

  test('another takes its place, so as many are always in the air', () => {
    const fall = petalFall()
    for (let i = 0; i < 2000; i++) {
      const before = new Set(fall.air.map(({ petal }) => petal))
      const landed = fall.pass(TICK, inAir)
      expect(fall.air.length).toBe(inAir)
      const isNew = ({ petal }: { petal: number }) => !before.has(petal)
      if (i > 0) expect(fall.air.filter(isNew).length).toBe(landed.length)
    }
  })

  test('ten hours need no more memory than a full floor', () => {
    const fall = petalFall()
    const landed = run(fall, 36_000, inAir)
    expect(landed.length).toBeGreaterThan(PETALS * 5)
    expect(fall.lying.size).toBe(PETALS)
    expect(fall.air.length).toBe(inAir)
  })
})

test('the next to land is drawn first, as it will lie under the others', () => {
  const fall = petalFall()
  run(fall, 30, 40)
  const left = fall.air.map(({ since, lasts }) => lasts - since)
  expect(left).toEqual(left.toSorted((a, b) => a - b))
})

test('a narrower window lets the surplus land, and lets none vanish', () => {
  const fall = petalFall()
  const wide = run(fall, 5, 90)
  const air = fall.air.map(({ petal }) => petal)
  run(fall, 9, 45)
  expect(fall.air.length).toBe(45)
  for (const petal of [...wide, ...air])
    expect(fall.lying.has(petal)).toBe(true)
})

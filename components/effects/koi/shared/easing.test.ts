import { expect, test } from 'bun:test'
import { easeToward, springSpeed, stepToward } from './easing'

test('easing closes a share of the gap and never passes the goal', () => {
  expect(easeToward(0, 10, 3, 0.1)).toBeCloseTo(3, 9)
  expect(easeToward(0, 10, 3, 5)).toBe(10)
})

test('a step is never longer than allowed, in either direction', () => {
  expect(stepToward(0, 10, 2)).toBe(2)
  expect(stepToward(0, -10, 2)).toBe(-2)
  expect(stepToward(0, 1, 2)).toBe(1)
})

test('a spring comes to its goal and does not swing past it', () => {
  let at = 0
  let speed = 0
  let highest = 0
  for (let tick = 0; tick < 180; tick++) {
    speed = springSpeed(1 - at, speed, 40, 1 / 60)
    at += speed / 60
    highest = Math.max(highest, at)
  }
  expect(at).toBeCloseTo(1, 3)
  expect(highest).toBeLessThan(1.001)
})

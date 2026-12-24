import { expect, test } from 'bun:test'
import { StepClock } from './step-clock'

test('it steps evenly however uneven the pictures come', () => {
  const clock = new StepClock(0.25, 8)
  let steps = 0
  const step = () => steps++
  clock.pass(0.125, step)
  expect([steps, clock.share]).toEqual([0, 0.5])
  clock.pass(0.625, step)
  expect([steps, clock.share]).toEqual([3, 0])
})

test('a tab that slept does not catch up on all of it', () => {
  const clock = new StepClock(0.25, 8)
  let steps = 0
  clock.pass(3600, () => steps++)
  expect(steps).toBe(8)
})

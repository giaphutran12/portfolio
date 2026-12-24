import { describe, expect, test } from 'bun:test'
import type { World } from '@/components/effects/koi/world/world'
import { Judge } from './frame-rate-judge'

const world = {} as World

describe('the judge of the frames', () => {
  const watch = () => {
    const steps: number[] = []
    const judge = new Judge((step) => steps.push(step))
    const run = (ms: number) => {
      for (let i = 0; i < 80; i++) judge.note(ms, 1, world)
    }
    return { steps, run }
  }

  test('counts slow spells in a row', () => {
    const { steps, run } = watch()
    for (let i = 0; i < 3; i++) run(30)
    expect(steps).toEqual([1, 2, 3])
  })

  test('starts to count again after a good spell', () => {
    const { steps, run } = watch()
    for (let i = 0; i < 8; i++) {
      run(30)
      run(16)
    }
    expect(Math.max(...steps)).toBe(1)
  })
})

import { describe, expect, test } from 'bun:test'
import { CLOSES, OPENS, WAYS } from './veil-paint'

describe('the veil between two scenes', () => {
  test('every scene has its own way out', () => {
    const ways = Object.values(WAYS)
    expect(new Set(ways).size).toBe(ways.length)
    expect(Object.keys(WAYS)).toEqual([
      'chess',
      'parley',
      'around',
      'upright',
      'baldwin',
    ])
  })

  test('is over in a few seconds', () => {
    expect(CLOSES + OPENS).toBeLessThan(6)
  })
})

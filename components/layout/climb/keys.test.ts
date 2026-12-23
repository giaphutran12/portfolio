import { describe, expect, test } from 'bun:test'
import { type Press, strideOf } from './keys'

const WINDOW = 800
const press = (key: string, held: Partial<Press> = {}) =>
  strideOf(
    {
      key,
      shiftKey: false,
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      ...held,
    },
    WINDOW
  )

describe('keys on a page that climbs', () => {
  test('what goes down elsewhere goes on along the story', () => {
    for (const key of ['ArrowDown', 'PageDown', ' ', 'End']) {
      expect(press(key)).toBeGreaterThan(0)
    }
  })

  test('what goes up elsewhere goes back', () => {
    for (const key of ['ArrowUp', 'PageUp', 'Home']) {
      expect(press(key)).toBeLessThan(0)
    }
    expect(press(' ', { shiftKey: true })).toBeLessThan(0)
  })

  test('a page of keys leaves a little of the last one in view', () => {
    expect(press('PageDown')).toBeLessThan(WINDOW)
    expect(press('PageDown')).toBeGreaterThan(WINDOW / 2)
  })

  test('command and an arrow go all the way, as on a Mac', () => {
    const held = { metaKey: true }
    expect(press('ArrowDown', held)).toBe(Number.POSITIVE_INFINITY)
    expect(press('ArrowUp', held)).toBe(Number.NEGATIVE_INFINITY)
  })

  test('leaves every other key alone', () => {
    expect(press('a')).toBeNull()
    expect(press('Tab')).toBeNull()
    expect(press('ArrowDown', { shiftKey: true })).toBeNull()
    expect(press(' ', { metaKey: true })).toBeNull()
    expect(press('End', { ctrlKey: true })).toBeNull()
  })
})

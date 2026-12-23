import { describe, expect, test } from 'bun:test'
import { Finger } from './finger'

function swipe(from: number, to: number, ms: number) {
  const finger = new Finger()
  finger.begin(from, 0)
  const steps = Math.round(ms / 16)
  for (let i = 1; i <= steps; i++) {
    finger.move(from + ((to - from) * i) / steps, i * 16)
  }
  return { finger, end: steps * 16 }
}

describe('a finger on the climbing page', () => {
  test('a swipe up throws the reader on, a swipe down back', () => {
    const up = swipe(600, 200, 200)
    expect(up.finger.end(up.end)).toBeGreaterThan(500)
    const down = swipe(200, 600, 200)
    expect(down.finger.end(down.end)).toBeLessThan(-500)
  })

  test('a finger that stops before it lets go throws nothing', () => {
    const { finger, end } = swipe(600, 200, 200)
    expect(finger.end(end + 200)).toBe(0)
  })

  test('a trembling tap stays a tap', () => {
    const { finger, end } = swipe(300, 304, 100)
    expect(finger.isDragging).toBe(false)
    expect(finger.end(end)).toBe(0)
  })
})

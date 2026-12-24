import { expect, test } from 'bun:test'
import { turnBetween } from '@/components/effects/koi/shared/numbers'
import { TrailingSpine } from './trailing-spine'

const PIECES = 160
const LONG = 10

/** How far a body has turned from head to tail, behind a head that flew a ring. */
function turnedBehind(loose: number): number {
  const spine = new TrailingSpine({ x: 0, y: 0 }, 0, loose)
  let turned = 0
  for (let i = 1; i < PIECES; i++) {
    const before = spine.way
    const share = i / (PIECES - 1)
    spine.next(share * Math.PI * 2, { long: LONG, share })
    turned += turnBetween(before, spine.way)
  }
  return turned
}

test('on the rail the body lies in the ring the head has flown', () => {
  expect(turnedBehind(0)).toBeCloseTo(Math.PI * 2, 5)
})

test('in free flight it opens that ring instead of flying it again', () => {
  expect(turnedBehind(1)).toBeLessThan(Math.PI * 1.35)
})

test('it never stretches', () => {
  const spine = new TrailingSpine({ x: 0, y: 0 }, 0, 1)
  let last = { x: 0, y: 0 }
  for (let i = 1; i < PIECES; i++) {
    const share = i / (PIECES - 1)
    const { x, y } = spine.next(Math.sin(i / 9), { long: LONG, share })
    expect(Math.hypot(x - last.x, y - last.y)).toBeCloseTo(LONG, 6)
    last = { x, y }
  }
})

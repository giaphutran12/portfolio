import { describe, expect, test } from 'bun:test'
import { AnimalBody, SPINE_POINTS } from './animal-body'
import { DRAGON } from './growth'
import { LEGS, Leg } from './leg'

const HOLD = {
  at: [1200, 900, 0],
  back: [1, 0, 0],
  up: [0, -1, 0],
  side: [0, 0, 1],
  half: 100,
} as const

const FOLD_BEGINS = Math.floor(SPINE_POINTS * 0.8)
const TIP_BEGINS = Math.floor(SPINE_POINTS * 0.7)

function dragonLyingStraight(): AnimalBody {
  const legs = LEGS.map(
    (plan, i) =>
      new Leg(plan, i, {
        ...HOLD,
        at: [...HOLD.at],
        back: [...HOLD.back],
        up: [...HOLD.up],
        side: [...HOLD.side],
      })
  )
  const body = new AnimalBody(3.4, 1, { legs, seats: [0.08, 0.08, 0.56, 0.56] })
  body.growth = DRAGON
  for (const [i, spot] of body.spine.entries()) {
    spot.x = 4000 - i * 20
    spot.y = 1000
    spot.roll = -Math.PI / 2
  }
  return body
}

const FLYING = {
  heading: 0,
  lift: 0,
  jaw: 0,
  spread: 0,
  steer: 0,
  pace: 0,
  rush: 0,
} as const

function sharpestTurnOfTheTip({ spine }: AnimalBody): number {
  let sharpest = 0
  for (let i = TIP_BEGINS; i < SPINE_POINTS - 2; i++) {
    const [a, b, c] = [spine[i - 2], spine[i], spine[i + 2]]
    if (!(a && b && c)) continue
    const turn =
      Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)
    sharpest = Math.max(
      sharpest,
      Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)))
    )
  }
  return sharpest
}

function foldTheTail({ spine }: AnimalBody) {
  for (const [i, spot] of spine.entries()) {
    if (i <= FOLD_BEGINS) continue
    spot.x += (i - FOLD_BEGINS) * 34
    spot.y += (i - FOLD_BEGINS) * 14
  }
}

describe('the thin end of the tail', () => {
  test('is bent round where a hard flick would fold it', () => {
    const body = dragonLyingStraight()
    foldTheTail(body)
    expect(sharpestTurnOfTheTip(body)).toBeGreaterThan(1.5)
    body.easeTip(1)
    expect(sharpestTurnOfTheTip(body)).toBeGreaterThan(0.45)
    expect(sharpestTurnOfTheTip(body)).toBeLessThan(0.65)
  })

  test('may curl as it likes while he lies in the coil', () => {
    const body = dragonLyingStraight()
    foldTheTail(body)
    const before = body.spine.map(({ x, y }) => [x, y])
    body.easeTip(0)
    expect(body.spine.map(({ x, y }) => [x, y])).toEqual(before)
  })
})

test('a leg swings aside little by little when another part of him comes near', () => {
  const body = dragonLyingStraight()
  for (let tick = 0; tick < 5; tick++) {
    body.follow(1 / 60, FLYING)
    body.writeBones(
      { data: new Float32Array(SPINE_POINTS * 8), width: SPINE_POINTS },
      0
    )
  }
  const ankleOf = () => body.shapes[0]?.ankle ?? [0, 0, 0]
  const before = [...ankleOf()]
  const [x = 0, y = 0, z = 0] = before
  for (const spot of body.spine.slice(120, 140)) {
    Object.assign(spot, { x, y: y + 20, z })
  }
  const moves: number[] = []
  let last = before
  for (let tick = 0; tick < 30; tick++) {
    body.follow(1 / 60, FLYING)
    const now = [...ankleOf()]
    moves.push(Math.hypot(...now.map((value, i) => value - (last[i] ?? 0))))
    last = now
  }
  const moved = Math.hypot(...last.map((value, i) => value - (before[i] ?? 0)))
  expect(moved).toBeGreaterThan(body.halfAt(0.08) * 0.4)
  expect(Math.max(...moves)).toBeLessThan(body.halfAt(0.08) * 0.12)
})

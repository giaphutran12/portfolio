import { expect, test } from 'bun:test'
import { TICK } from '@/components/effects/koi/shared/clock'
import { BodyShake, FASTEST_SHAKE } from './body-shake'

const PLACES = [0, 0.25, 0.5, 0.75, 1]

function firstMoves(shake: BodyShake): number[] {
  const first = PLACES.map(() => Number.POSITIVE_INFINITY)
  shake.want(true)
  for (let time = 0; shake.isOn; time += TICK) {
    shake.step(TICK)
    for (const [i, place] of PLACES.entries()) {
      if (Math.abs(shake.at(place)) > 0.1)
        first[i] = Math.min(first[i] ?? time, time)
    }
  }
  return first
}

test('a shake starts at the head and runs to the tail', () => {
  const first = firstMoves(new BodyShake())
  expect(first).toEqual(first.toSorted((a, b) => a - b))
  expect((first.at(-1) ?? 0) - (first[0] ?? 0)).toBeGreaterThan(0.4)
})

test('it swings to both sides, no faster than it says, and ends still', () => {
  const shake = new BodyShake()
  shake.want(true)
  const swings: number[] = []
  while (shake.isOn) {
    shake.step(TICK)
    swings.push(shake.at(0))
  }
  expect(Math.min(...swings)).toBeLessThan(-0.6)
  expect(Math.max(...swings)).toBeGreaterThan(0.6)
  for (const [i, swing] of swings.slice(1).entries()) {
    expect(Math.abs(swing - (swings[i] ?? 0))).toBeLessThan(
      FASTEST_SHAKE * TICK * 1.1
    )
  }
  expect(PLACES.map((place) => shake.at(place))).toEqual([0, 0, 0, 0, 0])
})

import { describe, expect, test } from 'bun:test'
import { bestOf, isFastEnough } from './speed-test'

describe('the speed test of the graphics card', () => {
  const run = async (times: readonly number[]) => {
    let asked = 0
    const best = await bestOf(
      () => Promise.resolve(times[asked++] ?? 99),
      () => Promise.resolve()
    )
    return { asked, isFast: isFastEnough(best) }
  }

  test('asks a quick card once', async () => {
    expect(await run([4])).toEqual({ asked: 1, isFast: true })
  })

  test('forgives a card that was busy for a moment', async () => {
    expect(await run([60, 31, 5])).toEqual({ asked: 3, isFast: true })
  })

  test('gives up on one that stays slow', async () => {
    expect(await run([60, 50, 40, 40, 40])).toEqual({ asked: 5, isFast: false })
  })

  test('does not ask a pretend card again', async () => {
    expect(await run([400, 2])).toEqual({ asked: 1, isFast: false })
  })
})

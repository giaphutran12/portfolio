import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import { PADDING } from '@/components/effects/koi/page-parts/word-pictures'
import type { Box } from '@/components/effects/koi/shared/box'
import { rise } from '@/components/effects/koi/shared/numbers'
import type { Calm, Push } from './pond'

/**
 * Crests off the flanks of a body: page pixels between two places that push,
 * how far a push reaches past the skin, how strong it is, how many times a
 * second it swells, and how long one swell is on the skin.
 */
const CREST = {
  gap: 24,
  reach: 18,
  force: 7.5,
  beat: 1.8,
  length: 118,
} as const
/** Page pixels beside a body in which words may still be bent. */
const LENS_REACH = 64

export const touches = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  a.left + a.width > b.left &&
  a.top < b.top + b.height &&
  a.top + a.height > b.top

export function around(
  spots: Iterable<{ x: number; y: number }>,
  room: number
): Box {
  let left = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  let high = Number.POSITIVE_INFINITY
  let low = Number.NEGATIVE_INFINITY
  for (const { x, y } of spots) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    high = Math.min(high, y)
    low = Math.max(low, y)
  }
  return {
    left: left - room,
    top: high - room,
    width: right - left + room * 2,
    height: low - high + room * 2,
  }
}

/** Where a long body bends the page: a chain of small boxes, not one large. */
export function alongBody({ spine, unit, head }: AnimalBody): Box[] {
  const step = 10
  const room = unit + LENS_REACH
  const [x, y] = head.frame.at
  const boxes = [around([{ x, y }], unit * 2.6 + LENS_REACH)]
  for (let i = 0; i < spine.length - 1; i += step) {
    boxes.push(around(spine.slice(i, i + step + 1), room))
  }
  return boxes
}

/** Strokes of water stay away from a block. */
export const calmFor = (box: Box): Calm => ({
  left: box.left + PADDING - 10,
  top: box.top + PADDING - 10,
  width: Math.max(0, box.width - PADDING * 2 + 20),
  height: Math.max(0, box.height - PADDING * 2 + 20),
  soft: 54,
})

/** Narrow pushes along a body, stronger and weaker as its skin runs by. */
export function flanksOf(figure: AnimalBody, clock: number): Push[] {
  const { spine } = figure
  const found: Push[] = []
  let far: number = CREST.gap
  let run = 0
  for (let i = 1; i < spine.length; i++) {
    const spot = spine[i]
    const last = spine[i - 1]
    if (!(spot && last)) continue
    const step = Math.hypot(spot.x - last.x, spot.y - last.y)
    far += step
    run += step
    if (far < CREST.gap) continue
    far = 0
    const half = figure.halfAt(i / (spine.length - 1))
    const swell = Math.sin(
      (clock * CREST.beat + run / CREST.length) * Math.PI * 2
    )
    const force = CREST.force * rise(3, 16, half) * (0.5 + 0.5 * swell)
    if (force < 0.05) continue
    found.push([spot.x, spot.y, half + CREST.reach, 0, 0, force])
  }
  return found
}

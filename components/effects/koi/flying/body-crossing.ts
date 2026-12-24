import { clamp } from '@/components/effects/koi/shared/numbers'

/** A place on a body that is already laid, seen from the head. */
export interface Laid {
  x: number
  y: number
  z: number
}

interface Head {
  x: number
  y: number
  heading: number
  turnSpeed: number
  speed: number
  /** Half the width of the head with its jaws open, in pixels. */
  half: number
}

/** It sees its own body coming this long before it is there, in seconds. */
const FORESIGHT = 0.6
const LOOKS = 9
/** The body right behind the head is not in its way, in half widths. */
const NECK = 6
/** More than touching: air between the two, and room to rise in time. */
const AIR = 1.25
const REACH = 1.5
/** A body is laid in short strides. Every third is close enough to look at. */
const EVERY = 3

/**
 * How high the head has to be to roll over its own body instead of through it.
 * Returns null when nothing lies in its way.
 */
export function heightOver(
  head: Head,
  body: readonly Laid[],
  {
    stride,
    length,
    halfAt,
  }: {
    stride: number
    length: number
    halfAt: (share: number) => number
  }
): number | null {
  const first = Math.ceil((head.half * NECK) / stride)
  const last = Math.min(body.length, Math.floor(length / stride))
  if (first >= last) return null
  const tick = FORESIGHT / (LOOKS - 1)
  let highest: number | null = null
  let { x, y, heading } = head
  for (let look = 0; look < LOOKS; look++) {
    for (let i = first; i < last; i += EVERY) {
      const spot = body[i]
      if (!spot) continue
      const both = head.half + halfAt(clamp((i * stride) / length))
      const reach = both * REACH
      const dx = spot.x - x
      const dy = spot.y - y
      if (dx * dx + dy * dy > reach * reach) continue
      const height = spot.z + both * AIR
      if (highest === null || height > highest) highest = height
    }
    heading += head.turnSpeed * tick
    x += Math.cos(heading) * head.speed * tick
    y += Math.sin(heading) * head.speed * tick
  }
  return highest
}

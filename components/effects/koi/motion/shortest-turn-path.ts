import type { Point } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'

const TURN = Math.PI * 2
/** Radians between two places on a turn. */
const FINE = 0.16
/** Pixels between two places on the straight. */
const GAP = 60

const round = (angle: number) => ((angle % TURN) + TURN) % TURN

export interface Pose extends Point {
  heading: number
}

interface Way {
  first: number
  straight: number
  heading: number
  second: number
  length: number
}

/** One turn, a straight, one turn. `a` and `b` are 1 for a turn to the right. */
function wayWith(from: Pose, to: Pose, r: number, a: 1 | -1, b: 1 | -1) {
  const centre = (at: Pose, side: number) => ({
    x: at.x - Math.sin(at.heading) * r * side,
    y: at.y + Math.cos(at.heading) * r * side,
  })
  const start = centre(from, a)
  const end = centre(to, b)
  const dx = end.x - start.x
  const dy = end.y - start.y
  const apart = Math.hypot(dx, dy)
  const cross = a === b ? 0 : 2 * r
  if (apart < cross) return null
  const straight = Math.sqrt(apart ** 2 - cross ** 2)
  const heading =
    Math.atan2(dy, dx) + (a === b ? 0 : a * Math.asin(cross / (apart || 1)))
  const first = round((heading - from.heading) * a)
  const second = round((to.heading - heading) * b)
  return {
    first: first * a,
    straight,
    heading,
    second: second * b,
    length: (first + second) * r + straight,
  } satisfies Way
}

/**
 * The shortest way from one course onto another that never turns tighter than
 * `radius`: a round turn, a straight, a round turn. It leaves out both ends.
 */
export function shortestTurnPath(from: Pose, to: Pose, radius: number): Vec[] {
  const sides = [1, -1] as const
  const [best] = sides
    .flatMap((a) => sides.map((b) => wayWith(from, to, radius, a, b)))
    .filter((way) => way !== null)
    .toSorted((a, b) => a.length - b.length)
  if (!best) return []
  const spots: Vec[] = []
  let { x, y, heading } = from
  const turn = (angle: number) => {
    const side = Math.sign(angle)
    const steps = Math.ceil(Math.abs(angle) / FINE)
    const cx = x - Math.sin(heading) * radius * side
    const cy = y + Math.cos(heading) * radius * side
    for (let i = 0; i < steps; i++) {
      heading += angle / steps
      x = cx + Math.sin(heading) * radius * side
      y = cy - Math.cos(heading) * radius * side
      spots.push([x, y, 0])
    }
  }
  turn(best.first)
  const steps = Math.ceil(best.straight / GAP)
  for (let i = 0; i < steps; i++) {
    x += (Math.cos(best.heading) * best.straight) / steps
    y += (Math.sin(best.heading) * best.straight) / steps
    spots.push([x, y, 0])
  }
  turn(best.second)
  spots.pop()
  return spots
}

import type { Point } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'

const TURN = Math.PI * 2
const FINE = 0.16
const GAP = 60

const round = (angle: number) => ((angle % TURN) + TURN) % TURN

export interface Pose extends Point {
  heading: number
}

type Side = 1 | -1

const SIDES = [1, -1] as const

interface Way {
  first: number
  straight: number
  heading: number
  second: number
}

const centreOf = ({ x, y, heading }: Pose, radius: number, side: number) => ({
  x: x - Math.sin(heading) * radius * side,
  y: y + Math.cos(heading) * radius * side,
})

function wayWith(from: Pose, to: Pose, radius: number, a: Side, b: Side) {
  const start = centreOf(from, radius, a)
  const end = centreOf(to, radius, b)
  const dx = end.x - start.x
  const dy = end.y - start.y
  const apart = Math.hypot(dx, dy)
  const cross = a === b ? 0 : 2 * radius
  if (apart < cross) return null
  const lean = a === b ? 0 : a * Math.asin(cross / (apart || 1))
  const heading = Math.atan2(dy, dx) + lean
  return {
    first: round((heading - from.heading) * a) * a,
    straight: Math.sqrt(apart ** 2 - cross ** 2),
    heading,
    second: round((to.heading - heading) * b) * b,
  } satisfies Way
}

const lengthOf = ({ first, straight, second }: Way, radius: number) =>
  (Math.abs(first) + Math.abs(second)) * radius + straight

function addTurn(spots: Vec[], at: Pose, angle: number, radius: number) {
  const side = Math.sign(angle)
  const steps = Math.ceil(Math.abs(angle) / FINE)
  const centre = centreOf(at, radius, side)
  for (let i = 0; i < steps; i++) {
    at.heading += angle / steps
    at.x = centre.x + Math.sin(at.heading) * radius * side
    at.y = centre.y - Math.cos(at.heading) * radius * side
    spots.push([at.x, at.y, 0])
  }
}

function addStraight(spots: Vec[], at: Pose, { heading, straight }: Way) {
  const steps = Math.ceil(straight / GAP)
  for (let i = 0; i < steps; i++) {
    at.x += (Math.cos(heading) * straight) / steps
    at.y += (Math.sin(heading) * straight) / steps
    spots.push([at.x, at.y, 0])
  }
}

export function shortestTurnPath(from: Pose, to: Pose, radius: number): Vec[] {
  const [best] = SIDES.flatMap((a) =>
    SIDES.map((b) => wayWith(from, to, radius, a, b))
  )
    .filter((way) => way !== null)
    .toSorted((a, b) => lengthOf(a, radius) - lengthOf(b, radius))
  if (!best) return []
  const spots: Vec[] = []
  const at = { x: from.x, y: from.y, heading: from.heading }
  addTurn(spots, at, best.first, radius)
  addStraight(spots, at, best)
  addTurn(spots, at, best.second, radius)
  spots.pop()
  return spots
}

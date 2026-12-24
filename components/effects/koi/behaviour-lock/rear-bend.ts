import {
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'

const REAR_SHARE = 0.45
const DEGREES_PER_RADIAN = 180 / Math.PI
const STRAIGHT_CHORD_OVER_ARC = 0.97

export interface RearBend {
  totalTurnDegrees: number
  chordOverArc: number
  isNearlyStraight: boolean
}

const stretchesOf = (line: readonly Point[]) =>
  line
    .slice(1)
    .map((to, i) => {
      const from = line[i] ?? to
      return { x: to.x - from.x, y: to.y - from.y }
    })
    .filter(({ x, y }) => Math.hypot(x, y) > 0)

export function rearBendOf(spine: readonly Point[]): RearBend {
  const rear = spine.slice(Math.floor(spine.length * (1 - REAR_SHARE)))
  const stretches = stretchesOf(rear)
  const arcPx = stretches.reduce((sum, { x, y }) => sum + Math.hypot(x, y), 0)
  const headings = stretches.map(({ x, y }) => Math.atan2(y, x))
  const totalTurn = headings.reduce(
    (sum, heading, i) =>
      sum + Math.abs(turnBetween(headings[i - 1] ?? heading, heading)),
    0
  )
  const chordOverArc = arcPx > 0 ? chordOf(rear) / arcPx : 1
  return {
    totalTurnDegrees: totalTurn * DEGREES_PER_RADIAN,
    chordOverArc,
    isNearlyStraight: chordOverArc > STRAIGHT_CHORD_OVER_ARC,
  }
}

export function averageRearBend(bends: readonly RearBend[]): {
  degrees: number
  nearlyStraightShare: number
} {
  const turned = bends.reduce((sum, bend) => sum + bend.totalTurnDegrees, 0)
  const straight = bends.filter(({ isNearlyStraight }) => isNearlyStraight)
  return {
    degrees: turned / bends.length,
    nearlyStraightShare: straight.length / bends.length,
  }
}

function chordOf(line: readonly Point[]): number {
  const first = line[0]
  const last = line.at(-1)
  return first && last ? Math.hypot(last.x - first.x, last.y - first.y) : 0
}

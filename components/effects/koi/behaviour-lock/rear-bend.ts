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

export function rearBendOf(spine: readonly Point[]): RearBend {
  const rear = spine.slice(Math.floor(spine.length * (1 - REAR_SHARE)))
  let arcPx = 0
  let totalTurn = 0
  let lastHeading: number | null = null
  for (const [i, to] of rear.entries()) {
    const from = rear[i - 1]
    if (!from) continue
    const lengthPx = Math.hypot(to.x - from.x, to.y - from.y)
    if (lengthPx === 0) continue
    arcPx += lengthPx
    const heading = Math.atan2(to.y - from.y, to.x - from.x)
    if (lastHeading !== null) {
      totalTurn += Math.abs(turnBetween(lastHeading, heading))
    }
    lastHeading = heading
  }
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

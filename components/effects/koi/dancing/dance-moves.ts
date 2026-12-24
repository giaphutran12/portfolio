import type { Point } from '@/components/effects/koi/shared/numbers'

/** One is half of the shorter side of his ground, so a move fits any screen. */
type Ones = number

/** Straight on, or round a bend: to the right when `turn` is above 0. */
type Stroke = { ahead: Ones } | { turn: number; radius: Ones }

export interface Move {
  name: string
  /** Whole turns around his own length on the way. */
  rolls?: number
  strokes: readonly Stroke[]
}

const HALF = Math.PI
const QUARTER = Math.PI / 2
const EIGHTH = Math.PI / 4
const SPOT_EVERY: Ones = 0.12

const ahead = (ones: Ones): Stroke => ({ ahead: ones })
const right = (turn: number, radius: Ones): Stroke => ({ turn, radius })
const left = (turn: number, radius: Ones): Stroke => ({ turn: -turn, radius })

const flip: Move = {
  name: 'flip',
  strokes: [ahead(0.9), left(2 * HALF, 0.52), ahead(0.3)],
}

const doubleFlip: Move = {
  name: 'double flip',
  strokes: [
    ahead(0.5),
    left(2 * HALF, 0.5),
    ahead(0.55),
    left(2 * HALF, 0.5),
    ahead(0.2),
  ],
}

const barrelRoll: Move = {
  name: 'barrel roll',
  rolls: 2,
  strokes: [right(EIGHTH, 1.3), left(QUARTER, 1.3), right(EIGHTH, 1.3)],
}

const eight: Move = {
  name: 'eight',
  strokes: [
    ahead(0.5),
    right(HALF + QUARTER, 0.5),
    ahead(1),
    left(HALF + QUARTER, 0.5),
    ahead(0.4),
  ],
}

const coil: Move = {
  name: 'coil',
  strokes: [
    right(HALF, 0.8),
    right(HALF, 0.64),
    right(HALF, 0.48),
    left(QUARTER, 0.5),
  ],
}

const climbAndDrop: Move = {
  name: 'climb and drop',
  strokes: [
    ahead(0.4),
    left(QUARTER, 0.5),
    ahead(0.5),
    right(HALF, 0.45),
    ahead(0.6),
    left(QUARTER, 0.45),
    ahead(0.3),
  ],
}

const throughTheRing: Move = {
  name: 'through the ring',
  strokes: [
    right(2 * HALF + QUARTER, 0.75),
    right(HALF - EIGHTH, 0.42),
    ahead(1),
  ],
}

/** Laps so wide pass outside of the words, and the loops of the eight end there too. */
export const LAP: Ones = 0.9
const LOBE: Ones = 0.55
const LAP_STRAIGHT: Ones = 2 * (LOBE * (1 + Math.SQRT2) - LAP)

/** One lap round the words, then twice right across them. It ends where it began. */
export const ROUND_AND_ACROSS: Move = {
  name: 'round and across the words',
  strokes: [
    ahead(LAP_STRAIGHT / 2),
    right(HALF, LAP),
    ahead(LAP_STRAIGHT),
    right(QUARTER, LAP),
    right(QUARTER + EIGHTH, LOBE),
    ahead(2 * LOBE),
    left(HALF + QUARTER, LOBE),
    ahead(2 * LOBE),
    right(QUARTER + EIGHTH, LOBE),
    right(QUARTER, LAP),
    ahead(LAP_STRAIGHT / 2),
  ],
}

export const FLIPS = [flip, doubleFlip, barrelRoll] as const
export const FIGURES = [eight, coil, climbAndDrop, throughTheRing] as const

/** The spots of a move, from 0, 0 and on to the right. */
export function spotsOf({ strokes }: Move): Point[] {
  const spots: Point[] = [{ x: 0, y: 0 }]
  let [x, y, heading] = [0, 0, 0]
  for (const stroke of strokes) {
    const turn = 'turn' in stroke ? stroke.turn : 0
    const long =
      'turn' in stroke ? Math.abs(turn) * stroke.radius : stroke.ahead
    const parts = Math.ceil(long / SPOT_EVERY)
    const half = turn / parts / 2
    const step = (long / parts) * (half === 0 ? 1 : Math.sin(half) / half)
    for (let part = 0; part < parts; part++) {
      heading += half
      x += Math.cos(heading) * step
      y += Math.sin(heading) * step
      heading += half
      spots.push({ x, y })
    }
  }
  return spots
}

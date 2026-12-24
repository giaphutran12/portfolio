import type { Vec } from '@/components/effects/koi/drawing/sculpt/clay'

/** A place on a creature: where it is and which way its axes point. */
export interface Frame {
  at: Vec
  /** Toward the nose. */
  ahead: Vec
  /** Toward the back, away from the belly. */
  up: Vec
  /** Toward its side. */
  side: Vec
  /** Pixels in one unit of the creature. */
  unit: number
}

export const plus = (a: Vec, b: Vec, by = 1): Vec => [
  a[0] + b[0] * by,
  a[1] + b[1] * by,
  a[2] + b[2] * by,
]

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export const unit = (a: Vec): Vec => {
  const size = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / size, a[1] / size, a[2] / size]
}

/** Turns a direction given in the creature's own axes into the page's. */
export const wayIn = ({ ahead, up, side }: Frame, [x, y, z]: Vec): Vec => [
  ahead[0] * x + up[0] * y + side[0] * z,
  ahead[1] * x + up[1] * y + side[1] * z,
  ahead[2] * x + up[2] * y + side[2] * z,
]

export const spotIn = (frame: Frame, spot: Vec): Vec =>
  plus(frame.at, wayIn(frame, spot), frame.unit)

/**
 * The axes of a body that points along `ahead`. At roll 0 we look at its back.
 * A negative roll lifts the back to the left of its heading, which is up on
 * the screen for a body that swims to the right.
 */
export function frameOf(
  at: Vec,
  heading: Vec,
  roll: number,
  size: number
): Frame {
  const ahead = unit(heading)
  const right = unit([-ahead[1], ahead[0], 0])
  const lift = cross(ahead, right)
  const cos = Math.cos(roll)
  const sin = Math.sin(roll)
  const up: Vec = [
    lift[0] * cos + right[0] * sin,
    lift[1] * cos + right[1] * sin,
    lift[2] * cos + right[2] * sin,
  ]
  return { at, ahead, up, side: cross(ahead, up), unit: size }
}

/** Turns a frame around one of its own axes. */
export function turned(
  frame: Frame,
  axis: 'ahead' | 'up' | 'side',
  by: number
): Frame {
  const cos = Math.cos(by)
  const sin = Math.sin(by)
  const spin = (a: Vec, b: Vec): [Vec, Vec] => [
    [a[0] * cos + b[0] * sin, a[1] * cos + b[1] * sin, a[2] * cos + b[2] * sin],
    [b[0] * cos - a[0] * sin, b[1] * cos - a[1] * sin, b[2] * cos - a[2] * sin],
  ]
  if (axis === 'ahead') {
    const [up, side] = spin(frame.up, frame.side)
    return { ...frame, up, side }
  }
  if (axis === 'up') {
    const [ahead, side] = spin(frame.ahead, frame.side)
    return { ...frame, ahead, side }
  }
  const [ahead, up] = spin(frame.ahead, frame.up)
  return { ...frame, ahead, up }
}

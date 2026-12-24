import { add, cross, unit, type Vec } from './vectors'

export interface Frame {
  at: Vec
  ahead: Vec
  up: Vec
  side: Vec
  unit: number
}

export const wayIn = ({ ahead, up, side }: Frame, [x, y, z]: Vec): Vec => [
  ahead[0] * x + up[0] * y + side[0] * z,
  ahead[1] * x + up[1] * y + side[1] * z,
  ahead[2] * x + up[2] * y + side[2] * z,
]

export const spotIn = (frame: Frame, spot: Vec): Vec =>
  add(frame.at, wayIn(frame, spot), frame.unit)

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

export function turned(frame: Frame, axis: 'up' | 'side', by: number): Frame {
  const cos = Math.cos(by)
  const sin = Math.sin(by)
  const spin = (a: Vec, b: Vec): [Vec, Vec] => [
    [a[0] * cos + b[0] * sin, a[1] * cos + b[1] * sin, a[2] * cos + b[2] * sin],
    [b[0] * cos - a[0] * sin, b[1] * cos - a[1] * sin, b[2] * cos - a[2] * sin],
  ]
  if (axis === 'up') {
    const [ahead, side] = spin(frame.ahead, frame.side)
    return { ...frame, ahead, side }
  }
  const [ahead, up] = spin(frame.ahead, frame.up)
  return { ...frame, ahead, up }
}

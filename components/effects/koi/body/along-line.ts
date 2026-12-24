import { clamp, mix, type Point } from '@/components/effects/koi/shared/numbers'
import {
  dot,
  size,
  type Vec,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'

/** The row before a share of a line, and how far it is on to the next. */
export function rowBefore(count: number, share: number): [number, number] {
  const place = clamp(share) * (count - 1)
  const i = Math.min(count - 2, Math.floor(place))
  return [i, place - i]
}

/** A smooth way from row `i` to the next that also respects their neighbours. */
export function splineAlong<Row>(
  rows: readonly Row[],
  i: number,
  share: number,
  read: (row: Row) => number
): number {
  const valueAt = (k: number) => read(rows[clamp(k, 0, rows.length - 1)] as Row)
  const [a, b, c, d] = [
    valueAt(i - 1),
    valueAt(i),
    valueAt(i + 1),
    valueAt(i + 2),
  ]
  return (
    0.5 *
    (2 * b +
      (c - a) * share +
      (2 * a - 5 * b + 4 * c - d) * share * share +
      (3 * b - a - 3 * c + d) * share * share * share)
  )
}

/** The way of a line at one of its places, from the place before to the next. */
export function directionAlong(line: readonly Point[], i: number): Point {
  const before = line[Math.max(0, i - 1)] as Point
  const next = line[Math.min(line.length - 1, i + 1)] as Point
  const distance = Math.hypot(next.x - before.x, next.y - before.y) || 1
  return {
    x: (next.x - before.x) / distance,
    y: (next.y - before.y) / distance,
  }
}

/** The camera moved: a point goes along with the picture. */
export function carryPoint(point: Point, by: number, dx: number, dy: number) {
  point.x = point.x * by + dx
  point.y = point.y * by + dy
}

export const carried = ([x, y, z]: Vec, by: number, dx: number, dy: number) =>
  [x * by + dx, y * by + dy, z * by] as const

interface Spot extends Point {
  z: number
}

/**
 * Where a line turns sharper than `mostTurn` it is drawn straighter, more the
 * sharper it is. True when it did.
 */
export function straightenFold(
  line: readonly Spot[],
  i: number,
  { reach, mostTurn }: { reach: number; mostTurn: number }
): boolean {
  const [a, b, c] = [line[i - reach], line[i], line[i + reach]]
  if (!(a && b && c)) return false
  const first: Vec3 = [b.x - a.x, b.y - a.y, b.z - a.z]
  const next: Vec3 = [c.x - b.x, c.y - b.y, c.z - b.z]
  const long = size(first) * size(next) || 1
  const turn = Math.acos(clamp(dot(first, next) / long, -1, 1))
  const by = clamp(turn / mostTurn - 1) * 0.5
  b.x = mix(b.x, (a.x + c.x) / 2, by)
  b.y = mix(b.y, (a.y + c.y) / 2, by)
  b.z = mix(b.z, (a.z + c.z) / 2, by)
  return by > 0
}

import { clamp, type Point } from '@/components/effects/koi/shared/numbers'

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

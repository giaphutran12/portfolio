import { clamp } from '@/components/effects/koi/shared/numbers'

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

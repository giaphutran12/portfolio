import type { Point } from '@/components/effects/koi/shared/numbers'

export function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)
}

export function smallestRingPx(line: readonly Point[]): number {
  const spots = line.filter((_, i) => i % 3 === 0)
  let least = Number.POSITIVE_INFINITY
  for (let i = 1; i < spots.length; i++) {
    const a = spots[i - 1]
    const b = spots[i]
    let far = 0
    for (let k = i + 1; k < spots.length; k++) {
      const c = spots[k - 1]
      const d = spots[k]
      if (!(a && b && c && d)) continue
      far += Math.hypot(d.x - c.x, d.y - c.y)
      if (k > i + 1 && crosses(a, b, c, d)) least = Math.min(least, far)
    }
  }
  return least
}

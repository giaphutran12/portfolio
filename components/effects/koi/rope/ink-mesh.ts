import type { Vec3 } from './vectors'

/** Place 3, place in the stroke 2, paint 3, then kind, light, seed, width. */
export const INK_STRIDE = 12

export type Paint = readonly [red: number, green: number, blue: number]

export const PAINTS = {
  cream: [0.988, 0.952, 0.905],
  milk: [0.955, 0.905, 0.845],
  sand: [0.88, 0.795, 0.71],
  stone: [0.71, 0.64, 0.585],
  ash: [0.58, 0.515, 0.47],
  umber: [0.42, 0.365, 0.33],
  bark: [0.29, 0.245, 0.22],
  line: [0.105, 0.085, 0.074],
  tongue: [0.5, 0.42, 0.37],
  red: [0.93, 0.17, 0.11],
  blood: [0.42, 0.05, 0.03],
  white: [1, 1, 1],
} as const satisfies Record<string, Paint>

export type PaintName = keyof typeof PAINTS

export const KIND = {
  fill: 0,
  hair: 1,
  line: 2,
  fin: 3,
  whisker: 4,
  veil: 5,
  glow: 6,
  wash: 7,
} as const

export interface Stroke {
  kind: number
  paint: Paint
  light: number
  seed: number
  /** Half the width at a share of the way, in pixels of the drawing. */
  half: (share: number) => number
}

/** Flat ink: strokes and filled shapes, written anew each frame. */
export class InkMesh {
  readonly data: Float32Array
  readonly corners: Uint16Array
  count = 0
  used = 0

  constructor(most: number) {
    this.data = new Float32Array(most * INK_STRIDE)
    this.corners = new Uint16Array(most * 6)
  }

  clear() {
    this.count = 0
    this.used = 0
  }

  private isFull(more: number) {
    return (this.count + more) * INK_STRIDE > this.data.length
  }

  /** Lays a band along a line of points, flat to the eye. */
  ribbon(points: readonly Vec3[], stroke: Stroke) {
    const { data, corners } = this
    const steps = points.length
    if (steps < 2 || this.isFull(steps * 2)) return
    const first = this.count
    const { kind, paint, light, seed, half } = stroke
    const widest = half(0.35)
    for (let i = 0; i < steps; i++) {
      const at = points[i]
      const before = points[Math.max(0, i - 1)]
      const after = points[Math.min(steps - 1, i + 1)]
      if (!(at && before && after)) continue
      const dx = after[0] - before[0]
      const dy = after[1] - before[1]
      const size = Math.hypot(dx, dy) || 1
      const share = i / (steps - 1)
      const wide = half(share)
      for (const side of [-1, 1]) {
        const k = this.count * INK_STRIDE
        data[k] = at[0] - (dy / size) * wide * side
        data[k + 1] = at[1] + (dx / size) * wide * side
        data[k + 2] = at[2]
        data[k + 3] = share
        data[k + 4] = side
        data[k + 5] = paint[0]
        data[k + 6] = paint[1]
        data[k + 7] = paint[2]
        data[k + 8] = kind
        data[k + 9] = light
        data[k + 10] = seed
        data[k + 11] = widest
        this.count += 1
      }
    }
    for (let i = 0; i < steps - 1; i++) {
      const a = first + i * 2
      corners[this.used] = a
      corners[this.used + 1] = a + 1
      corners[this.used + 2] = a + 2
      corners[this.used + 3] = a + 1
      corners[this.used + 4] = a + 3
      corners[this.used + 5] = a + 2
      this.used += 6
    }
  }

  /** Fills an outline that was cut into triangles before. */
  shape(
    spots: Float32Array,
    triangles: Uint16Array,
    { paint, light, seed, z }: Omit<Stroke, 'kind' | 'half'> & { z: number }
  ) {
    const { data, corners } = this
    const total = spots.length / 2
    if (this.isFull(total)) return
    const first = this.count
    for (let i = 0; i < total; i++) {
      const k = this.count * INK_STRIDE
      data[k] = spots[i * 2] ?? 0
      data[k + 1] = spots[i * 2 + 1] ?? 0
      data[k + 2] = z
      data[k + 3] = 0
      data[k + 4] = 0
      data[k + 5] = paint[0]
      data[k + 6] = paint[1]
      data[k + 7] = paint[2]
      data[k + 8] = KIND.fill
      data[k + 9] = light
      data[k + 10] = seed
      data[k + 11] = 0
      this.count += 1
    }
    for (const corner of triangles) {
      corners[this.used] = first + corner
      this.used += 1
    }
  }
}

/** Cuts a closed outline into triangles, one ear after the other. */
export function cutShape(spots: ArrayLike<number>): Uint16Array {
  const total = spots.length / 2
  const x = (i: number) => spots[i * 2] ?? 0
  const y = (i: number) => spots[i * 2 + 1] ?? 0
  let area = 0
  for (let i = 0; i < total; i++) {
    const j = (i + 1) % total
    area += x(i) * y(j) - x(j) * y(i)
  }
  const left = Array.from({ length: total }, (_, i) =>
    area > 0 ? i : total - 1 - i
  )
  const turn = (a: number, b: number, c: number) =>
    (x(b) - x(a)) * (y(c) - y(a)) - (y(b) - y(a)) * (x(c) - x(a))
  const found: number[] = []
  let tries = left.length * 2
  while (left.length > 2 && tries > 0) {
    let isCut = false
    for (let i = 0; i < left.length; i++) {
      const a = left[(i + left.length - 1) % left.length] ?? 0
      const b = left[i] ?? 0
      const c = left[(i + 1) % left.length] ?? 0
      if (turn(a, b, c) <= 1e-6) continue
      const isFree = left.every(
        (p) =>
          p === a ||
          p === b ||
          p === c ||
          turn(a, b, p) < 0 ||
          turn(b, c, p) < 0 ||
          turn(c, a, p) < 0
      )
      if (!isFree) continue
      found.push(a, b, c)
      left.splice(i, 1)
      isCut = true
      break
    }
    if (!isCut) left.splice(0, 1)
    tries -= 1
  }
  return Uint16Array.from(found)
}

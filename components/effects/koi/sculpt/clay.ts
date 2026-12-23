/** Clay: a shape as a distance. Negative inside, zero on the skin. */
export type Vec = readonly [x: number, y: number, z: number]
export type Clay = (x: number, y: number, z: number) => number

export const lerp = (from: number, to: number, share: number) =>
  from + (to - from) * share

export function ball([cx, cy, cz]: Vec, [rx, ry, rz]: Vec, tilt = 0): Clay {
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  return (x, y, z) => {
    const dx = x - cx
    const dy = y - cy
    const u = (dx * cos + dy * sin) / rx
    const v = (dy * cos - dx * sin) / ry
    const w = (z - cz) / rz
    const near = Math.hypot(u, v, w)
    const slope = Math.hypot(u / rx, v / ry, w / rz)
    return slope > 1e-6 ? (near * (near - 1)) / slope : -Math.min(rx, ry, rz)
  }
}

/** A limb between two spots, each with its own thickness. */
export function limb(a: Vec, b: Vec, ra: number, rb: number, flat = 1): Clay {
  const bx = b[0] - a[0]
  const by = b[1] - a[1]
  const bz = (b[2] - a[2]) / flat
  const size = bx * bx + by * by + bz * bz || 1e-9
  return (x, y, z) => {
    const px = x - a[0]
    const py = y - a[1]
    const pz = (z - a[2]) / flat
    const share = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / size))
    const far = Math.hypot(px - bx * share, py - by * share, pz - bz * share)
    return (far - lerp(ra, rb, share)) * Math.min(1, flat)
  }
}

type Spot = readonly [x: number, y: number, z: number, thickness: number]

function curved(spots: readonly Spot[], pieces: number): Spot[] {
  const found: Spot[] = []
  for (let i = 0; i < spots.length - 1; i++) {
    const p1 = spots[i]
    const p2 = spots[i + 1]
    if (!(p1 && p2)) continue
    const p0 = spots[i - 1] ?? p1
    const p3 = spots[i + 2] ?? p2
    for (let step = 0; step < pieces; step++) {
      const t = step / pieces
      const at = (k: 0 | 1 | 2 | 3) =>
        0.5 *
        (2 * p1[k] +
          (p2[k] - p0[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t)
      found.push([at(0), at(1), at(2), Math.max(0.002, at(3))])
    }
  }
  const last = spots.at(-1)
  if (last) found.push(last)
  return found
}

/** A limb that curves through several spots. */
export function rope(spots: readonly Spot[], flat = 1, pieces = 6): Clay {
  const smooth = curved(spots, pieces)
  const parts = smooth.slice(1).map((to, index) => {
    const from = smooth[index] ?? to
    return limb(
      [from[0], from[1], from[2]],
      [to[0], to[1], to[2]],
      from[3],
      to[3],
      flat
    )
  })
  return (x, y, z) => {
    let least = Number.POSITIVE_INFINITY
    for (const part of parts) least = Math.min(least, part(x, y, z))
    return least
  }
}

/** Joins two shapes with a soft seam. */
export function blend(a: number, b: number, soft: number): number {
  if (!Number.isFinite(a)) return b
  const h = Math.max(soft - Math.abs(a - b), 0) / soft
  return Math.min(a, b) - h * h * h * soft * (1 / 6)
}

/** Cuts b out of a with a soft edge. */
export function carve(a: number, b: number, soft: number): number {
  return -blend(-a, b, soft)
}

export function slopeOf(clay: Clay, x: number, y: number, z: number): Vec {
  const e = 0.004
  const gx = clay(x + e, y, z) - clay(x - e, y, z)
  const gy = clay(x, y + e, z) - clay(x, y - e, z)
  const gz = clay(x, y, z + e) - clay(x, y, z - e)
  const size = Math.hypot(gx, gy, gz) || 1
  return [gx / size, gy / size, gz / size]
}

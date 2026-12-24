import { plus, unit } from '@/components/effects/koi/shared/frame'
import { clamp, mix } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { nearestOnLine } from './geometry'

/** Clay: a shape as a distance. Negative inside, zero on the skin. */
export type Clay = (x: number, y: number, z: number) => number

type Spot = readonly [x: number, y: number, z: number, thickness: number]

const PIECES_BETWEEN_SPOTS = 6
const SLOPE_STEP = 0.004
const RELIEF_STEPS = 5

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

export function limb(from: Spot, to: Spot, flat = 1): Clay {
  const start: Vec = [from[0], from[1], from[2] / flat]
  const end: Vec = [to[0], to[1], to[2] / flat]
  return (x, y, z) => {
    const { shareAlong, distance } = nearestOnLine([x, y, z / flat], start, end)
    return distance - mix(from[3], to[3], clamp(shareAlong))
  }
}

function curved(spots: readonly Spot[]): Spot[] {
  const found = spots.slice(0, -1).flatMap((p1, i) => {
    const p0 = spots[i - 1] ?? p1
    const p2 = spots[i + 1] ?? p1
    const p3 = spots[i + 2] ?? p2
    return Array.from({ length: PIECES_BETWEEN_SPOTS }, (_, step): Spot => {
      const t = step / PIECES_BETWEEN_SPOTS
      const at = (k: 0 | 1 | 2 | 3) =>
        0.5 *
        (2 * p1[k] +
          (p2[k] - p0[k]) * t +
          (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t)
      return [at(0), at(1), at(2), Math.max(0.002, at(3))]
    })
  })
  return [...found, ...spots.slice(-1)]
}

/** A limb that curves through several spots. */
export function rope(spots: readonly Spot[], flat = 1): Clay {
  const smooth = curved(spots)
  const parts = smooth.slice(1).map((to, i) => limb(smooth[i] ?? to, to, flat))
  return (x, y, z) => {
    let nearest = Number.POSITIVE_INFINITY
    for (const part of parts) nearest = Math.min(nearest, part(x, y, z))
    return nearest
  }
}

function blend(a: number, b: number, softness: number): number {
  const overlap = Math.max(softness - Math.abs(a - b), 0) / softness
  return Math.min(a, b) - overlap * overlap * overlap * softness * (1 / 6)
}

const carve = (a: number, b: number, softness: number) =>
  -blend(-a, b, softness)

type Layer = (distance: number, x: number, y: number, z: number) => number

export const added =
  (clay: Clay, softness: number): Layer =>
  (distance, x, y, z) =>
    blend(distance, clay(x, y, z), softness)

export const cutOut =
  (clay: Clay, softness: number): Layer =>
  (distance, x, y, z) =>
    carve(distance, clay(x, y, z), softness)

export const sameOnBothSides =
  (core: Clay, layers: readonly Layer[]): Clay =>
  (x, y, signedZ) => {
    const z = Math.abs(signedZ)
    return layers.reduce(
      (distance, layer) => layer(distance, x, y, z),
      core(x, y, z)
    )
  }

export const slopeOf = (clay: Clay, [x, y, z]: Vec): Vec =>
  unit([
    clay(x + SLOPE_STEP, y, z) - clay(x - SLOPE_STEP, y, z),
    clay(x, y + SLOPE_STEP, z) - clay(x, y - SLOPE_STEP, z),
    clay(x, y, z + SLOPE_STEP) - clay(x, y, z - SLOPE_STEP),
  ])

/** 0 in a deep crease, about 0.5 on a plain, 1 on a sharp ridge. */
export function reliefAt(
  clay: Clay,
  point: Vec,
  out: Vec,
  reach: number
): number {
  let sum = 0
  let weights = 0
  for (let step = 1; step <= RELIEF_STEPS; step++) {
    const far = (reach * step) / RELIEF_STEPS
    const weight = 1 / step
    const outside = clay(...plus(point, out, far)) / far
    const inside = -clay(...plus(point, out, -far)) / far
    sum += weight * (Math.min(1, outside) - Math.min(1, inside) * 0.35)
    weights += weight
  }
  return clamp(sum / weights)
}

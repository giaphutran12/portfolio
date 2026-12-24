import type { Vec } from '@/components/effects/koi/drawing/sculpt/clay'
import type { RawMesh } from './glb'

const CELLS = 40
const RAYS = 48

/**
 * How open every corner is to the light around it, 0 deep in a fold and 1 out
 * in the open. Rays are sent from the skin and counted.
 */
export function opennessOf(
  { points, triangles }: RawMesh,
  normals: readonly Vec[],
  reach: number
): number[] {
  const low = [9, 9, 9]
  const high = [-9, -9, -9]
  for (const point of points) {
    for (const k of [0, 1, 2] as const) {
      low[k] = Math.min(low[k] ?? 0, point[k])
      high[k] = Math.max(high[k] ?? 0, point[k])
    }
  }
  const cell = Math.max(...high.map((v, k) => v - (low[k] ?? 0))) / CELLS
  const cells = new Map<number, number[]>()
  const spot = (v: number, k: number) => Math.floor((v - (low[k] ?? 0)) / cell)
  const key = (i: number, j: number, k: number) => i + 128 * (j + 128 * k)
  for (const [t, corners] of triangles.entries()) {
    const of = corners.map((corner) => points[corner] ?? [0, 0, 0])
    const range = ([0, 1, 2] as const).map((k) => {
      const all = of.map((point) => spot(point[k], k))
      return [Math.min(...all), Math.max(...all)] as const
    })
    const [x, y, z] = range
    if (!(x && y && z)) continue
    for (let i = x[0]; i <= x[1]; i++) {
      for (let j = y[0]; j <= y[1]; j++) {
        for (let k = z[0]; k <= z[1]; k++) {
          const list = cells.get(key(i, j, k))
          if (list) list.push(t)
          else cells.set(key(i, j, k), [t])
        }
      }
    }
  }
  const hits = (t: number, from: Vec, way: Vec): boolean => {
    const [ia, ib, ic] = triangles[t] ?? [0, 0, 0]
    const a = points[ia]
    const b = points[ib]
    const c = points[ic]
    if (!(a && b && c)) return false
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
    const p = [
      way[1] * e2[2] - way[2] * e2[1],
      way[2] * e2[0] - way[0] * e2[2],
      way[0] * e2[1] - way[1] * e2[0],
    ] as const
    const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]
    if (Math.abs(det) < 1e-12) return false
    const s = [from[0] - a[0], from[1] - a[1], from[2] - a[2]] as const
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det
    if (u < 0 || u > 1) return false
    const q = [
      s[1] * e1[2] - s[2] * e1[1],
      s[2] * e1[0] - s[0] * e1[2],
      s[0] * e1[1] - s[1] * e1[0],
    ] as const
    const v = (way[0] * q[0] + way[1] * q[1] + way[2] * q[2]) / det
    if (v < 0 || u + v > 1) return false
    const far = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det
    return far > 1e-4 && far < reach
  }
  const isBlocked = (from: Vec, way: Vec): boolean => {
    const steps = Math.ceil(reach / (cell * 0.5))
    let last = -1
    for (let step = 0; step <= steps; step++) {
      const far = step * cell * 0.5
      const here = key(
        spot(from[0] + way[0] * far, 0),
        spot(from[1] + way[1] * far, 1),
        spot(from[2] + way[2] * far, 2)
      )
      if (here === last) continue
      last = here
      for (const t of cells.get(here) ?? []) if (hits(t, from, way)) return true
    }
    return false
  }
  const golden = Math.PI * (3 - Math.sqrt(5))
  return points.map((point, corner) => {
    const n = normals[corner] ?? [0, 1, 0]
    const from: Vec = [
      point[0] + n[0] * 0.004,
      point[1] + n[1] * 0.004,
      point[2] + n[2] * 0.004,
    ]
    let open = 0
    let all = 0
    for (let i = 0; i < RAYS; i++) {
      const y = 1 - (2 * (i + 0.5)) / RAYS
      const r = Math.sqrt(1 - y * y)
      const way: Vec = [Math.cos(golden * i) * r, y, Math.sin(golden * i) * r]
      const lean = way[0] * n[0] + way[1] * n[1] + way[2] * n[2]
      if (lean <= 0.05) continue
      all += lean
      if (!isBlocked(from, way)) open += lean
    }
    return all > 0 ? open / all : 1
  })
}

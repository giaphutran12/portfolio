import type { Vec } from '@/components/effects/koi/shared/vectors'
import { type Clay, slopeOf } from './clay'

export interface Skin {
  points: Vec[]
  triangles: [number, number, number][]
}

export interface Bounds {
  from: Vec
  to: Vec
  cell: number
}

/** Wraps the clay in triangles (surface nets), then pulls them onto the skin. */
export function wrap(clay: Clay, { from, to, cell }: Bounds): Skin {
  const nx = Math.ceil((to[0] - from[0]) / cell) + 1
  const ny = Math.ceil((to[1] - from[1]) / cell) + 1
  const nz = Math.ceil((to[2] - from[2]) / cell) + 1
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const field = new Float32Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        field[at(i, j, k)] = clay(
          from[0] + i * cell,
          from[1] + j * cell,
          from[2] + k * cell
        )
      }
    }
  }

  const points: Vec[] = []
  const owner = new Int32Array(nx * ny * nz).fill(-1)
  const value = (i: number, j: number, k: number) => field[at(i, j, k)] ?? 1
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let crossings = 0
        let sx = 0
        let sy = 0
        let sz = 0
        const cross = ([ai, aj, ak]: Vec, [bi, bj, bk]: Vec) => {
          const a = value(i + ai, j + aj, k + ak)
          const b = value(i + bi, j + bj, k + bk)
          if (a < 0 === b < 0) return
          const t = a / (a - b)
          crossings += 1
          sx += ai + (bi - ai) * t
          sy += aj + (bj - aj) * t
          sz += ak + (bk - ak) * t
        }
        for (const [a, b] of EDGES) cross(a, b)
        if (crossings === 0) continue
        owner[at(i, j, k)] = points.length
        points.push([
          from[0] + (i + sx / crossings) * cell,
          from[1] + (j + sy / crossings) * cell,
          from[2] + (k + sz / crossings) * cell,
        ])
      }
    }
  }

  const triangles: Skin['triangles'] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) triangles.push([a, c, b], [a, d, c])
    else triangles.push([a, b, c], [a, c, d])
  }
  const own = (i: number, j: number, k: number) => owner[at(i, j, k)] ?? -1
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const here = value(i, j, k) < 0
        if (here !== value(i + 1, j, k) < 0) {
          quad(
            own(i, j - 1, k - 1),
            own(i, j, k - 1),
            own(i, j, k),
            own(i, j - 1, k),
            !here
          )
        }
        if (here !== value(i, j + 1, k) < 0) {
          quad(
            own(i - 1, j, k - 1),
            own(i - 1, j, k),
            own(i, j, k),
            own(i, j, k - 1),
            !here
          )
        }
        if (here !== value(i, j, k + 1) < 0) {
          quad(
            own(i - 1, j - 1, k),
            own(i, j - 1, k),
            own(i, j, k),
            own(i - 1, j, k),
            !here
          )
        }
      }
    }
  }
  const skin = { points, triangles }
  settle(skin, clay, 2, 0.35)
  return skin
}

const EDGES: readonly (readonly [Vec, Vec])[] = [
  [
    [0, 0, 0],
    [1, 0, 0],
  ],
  [
    [0, 1, 0],
    [1, 1, 0],
  ],
  [
    [0, 0, 1],
    [1, 0, 1],
  ],
  [
    [0, 1, 1],
    [1, 1, 1],
  ],
  [
    [0, 0, 0],
    [0, 1, 0],
  ],
  [
    [1, 0, 0],
    [1, 1, 0],
  ],
  [
    [0, 0, 1],
    [0, 1, 1],
  ],
  [
    [1, 0, 1],
    [1, 1, 1],
  ],
  [
    [0, 0, 0],
    [0, 0, 1],
  ],
  [
    [1, 0, 0],
    [1, 0, 1],
  ],
  [
    [0, 1, 0],
    [0, 1, 1],
  ],
  [
    [1, 1, 0],
    [1, 1, 1],
  ],
]

export function neighboursOf(skin: Skin): number[][] {
  const near = skin.points.map(() => new Set<number>())
  for (const [a, b, c] of skin.triangles) {
    near[a]?.add(b).add(c)
    near[b]?.add(a).add(c)
    near[c]?.add(a).add(b)
  }
  return near.map((set) => [...set])
}

/** Evens out the triangles, then pulls every corner back onto the skin. */
export function settle(
  skin: Skin,
  clay: Clay,
  rounds: number,
  relax: number,
  near = neighboursOf(skin)
) {
  for (let round = 0; round < rounds; round++) {
    skin.points = skin.points.map((point, index): Vec => {
      const others = near[index] ?? []
      let [x, y, z] = point
      if (others.length > 0) {
        let ax = 0
        let ay = 0
        let az = 0
        for (const other of others) {
          const spot = skin.points[other] ?? point
          ax += spot[0]
          ay += spot[1]
          az += spot[2]
        }
        const count = others.length
        const [nx, ny, nz] = slopeOf(clay, x, y, z)
        const dx = ax / count - x
        const dy = ay / count - y
        const dz = az / count - z
        const out = dx * nx + dy * ny + dz * nz
        x += (dx - nx * out) * relax
        y += (dy - ny * out) * relax
        z += (dz - nz * out) * relax
      }
      return pull(clay, x, y, z)
    })
  }
}

function pull(clay: Clay, x: number, y: number, z: number): Vec {
  let [px, py, pz] = [x, y, z]
  for (let i = 0; i < 4; i++) {
    const far = clay(px, py, pz)
    if (Math.abs(far) < 0.0008) break
    const [nx, ny, nz] = slopeOf(clay, px, py, pz)
    const step = Math.max(-0.05, Math.min(0.05, far)) * 0.9
    px -= nx * step
    py -= ny * step
    pz -= nz * step
  }
  return [px, py, pz]
}

/** 0 in a deep crease, about 0.5 on a plain, 1 on a sharp ridge. */
export function reliefAt(clay: Clay, [x, y, z]: Vec, reach: number): number {
  const [nx, ny, nz] = slopeOf(clay, x, y, z)
  let sum = 0
  let weight = 0
  for (let i = 1; i <= 5; i++) {
    const far = (reach * i) / 5
    const w = 1 / i
    const outside = clay(x + nx * far, y + ny * far, z + nz * far) / far
    const inside = -clay(x - nx * far, y - ny * far, z - nz * far) / far
    sum += w * (Math.min(1, outside) - Math.min(1, inside) * 0.35)
    weight += w
  }
  return Math.max(0, Math.min(1, sum / weight + 0.0))
}

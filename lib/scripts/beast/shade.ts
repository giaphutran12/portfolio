import { cross, dot, plus } from '@/components/effects/koi/shared/frame'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { minus, ORIGIN } from './geometry'
import type { RawMesh } from './glb'

const CELLS_ALONG_LONGEST_SIDE = 40
const MOST_CELLS_A_SIDE = 128
const RAYS = 48
const GRAZING = 0.05
const STARTS_ABOVE_SKIN = 0.004
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

const RAY_WAYS = Array.from({ length: RAYS }, (_, i): Vec => {
  const y = 1 - (2 * (i + 0.5)) / RAYS
  const radius = Math.sqrt(1 - y * y)
  const angle = GOLDEN_ANGLE * i
  return [Math.cos(angle) * radius, y, Math.sin(angle) * radius]
})

type Corners = readonly [Vec, Vec, Vec]

function distanceAlongRay(from: Vec, way: Vec, [a, b, c]: Corners): number {
  const ab = minus(b, a)
  const ac = minus(c, a)
  const p = cross(way, ac)
  const slant = dot(ab, p)
  if (Math.abs(slant) < 1e-12) return Number.POSITIVE_INFINITY
  const s = minus(from, a)
  const u = dot(s, p) / slant
  const q = cross(s, ab)
  const v = dot(way, q) / slant
  const isInside = u >= 0 && v >= 0 && u + v <= 1
  return isInside ? dot(ac, q) / slant : Number.POSITIVE_INFINITY
}

const cellKey = ([i, j, k]: Vec) =>
  i + MOST_CELLS_A_SIDE * (j + MOST_CELLS_A_SIDE * k)

class TriangleGrid {
  private readonly low: Vec
  private readonly cellSize: number
  private readonly reach: number
  private readonly cells = new Map<number, Corners[]>()

  constructor({ points, triangles }: RawMesh, reach: number) {
    const [low, high] = boundsOf(points)
    this.low = low
    this.cellSize = Math.max(...minus(high, low)) / CELLS_ALONG_LONGEST_SIDE
    this.reach = reach
    for (const [a, b, c] of triangles) {
      this.add([points[a] ?? ORIGIN, points[b] ?? ORIGIN, points[c] ?? ORIGIN])
    }
  }

  private cellAt(point: Vec): Vec {
    const [x, y, z] = minus(point, this.low)
    const { cellSize } = this
    return [
      Math.floor(x / cellSize),
      Math.floor(y / cellSize),
      Math.floor(z / cellSize),
    ]
  }

  private add(corners: Corners) {
    const [from, to] = boundsOf(corners.map((corner) => this.cellAt(corner)))
    for (let i = from[0]; i <= to[0]; i++) {
      for (let j = from[1]; j <= to[1]; j++) {
        for (let k = from[2]; k <= to[2]; k++) {
          const key = cellKey([i, j, k])
          const cell = this.cells.get(key)
          if (cell) cell.push(corners)
          else this.cells.set(key, [corners])
        }
      }
    }
  }

  isBlocked(from: Vec, way: Vec): boolean {
    const stride = this.cellSize * 0.5
    const steps = Math.ceil(this.reach / stride)
    let last = -1
    for (let step = 0; step <= steps; step++) {
      const key = cellKey(this.cellAt(plus(from, way, step * stride)))
      if (key === last) continue
      last = key
      if (this.isHitInCell(key, from, way)) return true
    }
    return false
  }

  private isHitInCell(key: number, from: Vec, way: Vec): boolean {
    return (this.cells.get(key) ?? []).some((corners) => {
      const distance = distanceAlongRay(from, way, corners)
      return distance > 1e-4 && distance < this.reach
    })
  }
}

function boundsOf(points: readonly Vec[]): [low: Vec, high: Vec] {
  const pick = (choose: (a: number, b: number) => number) =>
    points.reduce(
      (a, b): Vec => [
        choose(a[0], b[0]),
        choose(a[1], b[1]),
        choose(a[2], b[2]),
      ]
    )
  return [pick(Math.min), pick(Math.max)]
}

/** 0 deep in a fold, 1 out in the open. Rays are sent from the skin and counted. */
function opennessAt(point: Vec, normal: Vec, grid: TriangleGrid): number {
  const from = plus(point, normal, STARTS_ABOVE_SKIN)
  let open = 0
  let all = 0
  for (const way of RAY_WAYS) {
    const lean = dot(way, normal)
    if (lean <= GRAZING) continue
    all += lean
    if (!grid.isBlocked(from, way)) open += lean
  }
  return all > 0 ? open / all : 1
}

export function opennessOf(
  mesh: RawMesh,
  normals: readonly Vec[],
  reach: number
): number[] {
  const grid = new TriangleGrid(mesh, reach)
  return mesh.points.map((point, corner) =>
    opennessAt(point, normals[corner] ?? [0, 1, 0], grid)
  )
}

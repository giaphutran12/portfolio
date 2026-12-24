import { cross, plus, unit } from '@/components/effects/koi/shared/frame'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { minus, ORIGIN } from './geometry'

export type Triangle = [number, number, number]

export interface RawMesh {
  points: Vec[]
  triangles: Triangle[]
}

interface Accessor {
  bufferView: number
  byteOffset?: number
  componentType: number
  count: number
}

interface Gltf {
  accessors: Accessor[]
  bufferViews: { byteOffset?: number; byteStride?: number }[]
  meshes: {
    primitives: { attributes: Record<string, number>; indices: number }[]
  }[]
}

const JSON_STARTS_AT = 20
const HEADER_BYTES = 28
const POINT_BYTES = 12
const UNSIGNED_INT = 5125
const JOINS_WITHIN = 1 / 20_000

/** Reads the one mesh of a GLB, and joins corners that lie on each other. */
export function readGlb(file: ArrayBuffer): RawMesh {
  const view = new DataView(file)
  const jsonBytes = view.getUint32(12, true)
  const gltf = JSON.parse(
    new TextDecoder().decode(new Uint8Array(file, JSON_STARTS_AT, jsonBytes))
  ) as Gltf
  const [primitive] = gltf.meshes[0]?.primitives ?? []
  if (!primitive) throw new Error('this GLB holds no mesh')
  const find = (index: number | undefined) =>
    findNumbers(gltf, HEADER_BYTES + jsonBytes, index)
  const { points, joined } = joinPoints(
    readPoints(view, find(primitive.attributes.POSITION))
  )
  const corners = readCorners(view, find(primitive.indices))
  return { points, triangles: trianglesOf(corners.map((i) => joined[i] ?? 0)) }
}

function findNumbers(gltf: Gltf, binaryStartsAt: number, index = -1) {
  const accessor = gltf.accessors[index]
  const place = gltf.bufferViews[accessor?.bufferView ?? -1]
  if (!(accessor && place)) throw new Error('this GLB misses numbers')
  const { byteOffset = 0, byteStride } = place
  return {
    ...accessor,
    from: binaryStartsAt + byteOffset + (accessor.byteOffset ?? 0),
    stride: byteStride,
  }
}

type Numbers = ReturnType<typeof findNumbers>

const readPoints = (
  view: DataView,
  { from, count, stride = POINT_BYTES }: Numbers
) =>
  Array.from({ length: count }, (_, i): Vec => {
    const at = from + i * stride
    return [
      view.getFloat32(at, true),
      view.getFloat32(at + 4, true),
      view.getFloat32(at + 8, true),
    ]
  })

const readCorners = (view: DataView, { from, count, componentType }: Numbers) =>
  Array.from({ length: count }, (_, i) =>
    componentType === UNSIGNED_INT
      ? view.getUint32(from + i * 4, true)
      : view.getUint16(from + i * 2, true)
  )

function joinPoints(spots: readonly Vec[]) {
  const points: Vec[] = []
  const known = new Map<string, number>()
  const joined = spots.map((spot) => {
    const key = spot.map((v) => Math.round(v / JOINS_WITHIN)).join()
    const old = known.get(key)
    if (old !== undefined) return old
    known.set(key, points.length)
    return points.push(spot) - 1
  })
  return { points, joined }
}

function trianglesOf(corners: readonly number[]): Triangle[] {
  const triangles: Triangle[] = []
  for (let i = 0; i < corners.length; i += 3) {
    const [a = 0, b = 0, c = 0] = corners.slice(i, i + 3)
    if (a !== b && b !== c && a !== c) triangles.push([a, b, c])
  }
  return triangles
}

/** Smooth ways out of the skin, larger triangles count for more. */
export function normalsOf({ points, triangles }: RawMesh): Vec[] {
  const sums = points.map(() => ORIGIN)
  for (const triangle of triangles) {
    const [a = ORIGIN, b = ORIGIN, c = ORIGIN] = triangle.map((i) => points[i])
    const way = cross(minus(b, a), minus(c, a))
    for (const corner of triangle) {
      sums[corner] = plus(sums[corner] ?? ORIGIN, way)
    }
  }
  return sums.map(unit)
}

/** Only the largest piece that hangs together. Crumbs are left out. */
export function largestOf(triangles: Triangle[]): Triangle[] {
  const boss = new Map<number, number>()
  const find = (corner: number): number => {
    let at = corner
    while ((boss.get(at) ?? at) !== at) at = boss.get(at) ?? at
    boss.set(corner, at)
    return at
  }
  for (const [a, b, c] of triangles) {
    boss.set(find(b), find(a))
    boss.set(find(c), find(a))
  }
  const sizes = new Map<number, number>()
  for (const [a] of triangles) {
    const at = find(a)
    sizes.set(at, (sizes.get(at) ?? 0) + 1)
  }
  const [best] = [...sizes].toSorted((x, y) => y[1] - x[1])
  return triangles.filter(([a]) => find(a) === best?.[0])
}

/** Drops corners no triangle uses, and orders the rest by first use. */
export function tidy(triangles: Triangle[]) {
  const order: number[] = []
  const place = new Map<number, number>()
  const corners = triangles.flatMap((triangle) =>
    triangle.map((corner) => {
      const known = place.get(corner)
      if (known !== undefined) return known
      place.set(corner, order.length)
      order.push(corner)
      return order.length - 1
    })
  )
  return { order, corners }
}

import type { Vec } from '@/components/effects/koi/drawing/sculpt/clay'

export interface RawMesh {
  points: Vec[]
  triangles: [number, number, number][]
}

interface Accessor {
  bufferView: number
  byteOffset?: number
  componentType: number
  count: number
  type: string
}

interface Gltf {
  accessors: Accessor[]
  bufferViews: { byteOffset?: number; byteStride?: number }[]
  meshes: {
    primitives: { attributes: Record<string, number>; indices: number }[]
  }[]
}

/** Reads the one mesh of a GLB, and joins corners that lie on each other. */
export function readGlb(file: ArrayBuffer): RawMesh {
  const view = new DataView(file)
  const words = view.getUint32(12, true)
  const json = JSON.parse(
    new TextDecoder().decode(new Uint8Array(file, 20, words))
  ) as Gltf
  const start = 28 + words
  const [primitive] = json.meshes[0]?.primitives ?? []
  if (!primitive) throw new Error('this GLB holds no mesh')
  const at = (index: number | undefined) => {
    const accessor = json.accessors[index ?? -1]
    const place = json.bufferViews[accessor?.bufferView ?? -1]
    if (!(accessor && place)) throw new Error('this GLB misses numbers')
    return {
      from: start + (place.byteOffset ?? 0) + (accessor.byteOffset ?? 0),
      stride: place.byteStride,
      ...accessor,
    }
  }
  const spots = at(primitive.attributes.POSITION)
  const corners = at(primitive.indices)
  const points: Vec[] = []
  const known = new Map<string, number>()
  const joined: number[] = []
  for (let i = 0; i < spots.count; i++) {
    const from = spots.from + i * (spots.stride ?? 12)
    const point: Vec = [
      view.getFloat32(from, true),
      view.getFloat32(from + 4, true),
      view.getFloat32(from + 8, true),
    ]
    const key = point.map((v) => Math.round(v * 20_000)).join()
    const old = known.get(key)
    joined.push(old ?? points.length)
    if (old === undefined) {
      known.set(key, points.length)
      points.push(point)
    }
  }
  const isWide = corners.componentType === 5125
  const read = (i: number) => {
    const from = corners.from + i * (isWide ? 4 : 2)
    const raw = isWide ? view.getUint32(from, true) : view.getUint16(from, true)
    return joined[raw] ?? 0
  }
  const triangles: RawMesh['triangles'] = []
  for (let i = 0; i < corners.count; i += 3) {
    const [a, b, c] = [read(i), read(i + 1), read(i + 2)]
    if (a !== b && b !== c && a !== c) triangles.push([a, b, c])
  }
  return { points, triangles }
}

/** Smooth ways out of the skin, larger triangles count for more. */
export function normalsOf({ points, triangles }: RawMesh): Vec[] {
  const sums = points.map(() => [0, 0, 0] as [number, number, number])
  for (const [i, j, k] of triangles) {
    const [a, b, c] = [points[i], points[j], points[k]]
    if (!(a && b && c)) continue
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const
    const n = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ] as const
    for (const corner of [i, j, k]) {
      const sum = sums[corner]
      if (!sum) continue
      sum[0] += n[0]
      sum[1] += n[1]
      sum[2] += n[2]
    }
  }
  return sums.map(([x, y, z]): Vec => {
    const size = Math.hypot(x, y, z) || 1
    return [x / size, y / size, z / size]
  })
}

/** Only the largest piece that hangs together. Crumbs are left out. */
export function largestOf(
  triangles: RawMesh['triangles']
): RawMesh['triangles'] {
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
export function tidy(triangles: RawMesh['triangles']) {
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

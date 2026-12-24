import {
  HEAD_PART,
  HEAD_SCALE,
  type Shape,
} from '@/components/effects/koi/drawing/packed-shapes'
import {
  type Clay,
  slopeOf,
} from '@/components/effects/koi/drawing/sculpt/clay'
import {
  jawClay,
  skullClay,
} from '@/components/effects/koi/drawing/sculpt/head'
import { reliefAt } from '@/components/effects/koi/drawing/sculpt/skin'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { largestOf, normalsOf, type RawMesh, tidy } from './glb'
import { opennessOf } from './shade'

/** The mesh looks a little to one side, and stands off its middle. */
const YAW = (16 * Math.PI) / 180
const OFF = 0.08
/** The neck enters here, in the mesh's own size. One of it is this many units. */
const NAPE = { x: 0.141, y: 0.28 } as const
export const HEAD_SIZE = 2.43
const HINGE = { x: 0.4, y: -0.1 } as const

const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const rise = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

function through(
  marks: readonly (readonly [number, number])[],
  at: number
): number {
  let from = marks[0] ?? [0, 0]
  for (const to of marks) {
    if (at <= to[0]) {
      return mix(from[1], to[1], clamp((at - from[0]) / (to[0] - from[0] || 1)))
    }
    from = to
  }
  return from[1]
}

/** The neck that came with the mesh: middle and half width at a height. */
const NECK = [
  { y: 0.02, x: -0.3, z: 0, rx: 0.3, rz: 0.36 },
  { y: -0.3, x: -0.38, z: -0.02, rx: 0.29, rz: 0.42 },
  { y: -0.55, x: -0.3, z: -0.02, rx: 0.36, rz: 0.43 },
  { y: -0.75, x: -0.22, z: -0.02, rx: 0.38, rz: 0.42 },
  { y: -1.02, x: -0.06, z: 0.1, rx: 0.24, rz: 0.34 },
] as const

/** How far from the middle of the old neck, 1 on its skin. */
function neckAt([x, y, z]: Vec): number {
  if (y > NECK[0].y) return 9
  let from: (typeof NECK)[number] = NECK[0]
  for (const to of NECK) {
    if (y >= to.y) {
      const t = clamp((y - from.y) / (to.y - from.y || 1))
      const at = (part: 'x' | 'z' | 'rx' | 'rz') => mix(from[part], to[part], t)
      return Math.hypot((x - at('x')) / at('rx'), (z - at('z')) / at('rz'))
    }
    from = to
  }
  return 0
}

const ANTLER = [
  [0.27, 0.36, 0.25],
  [0.16, 0.5, 0.33],
  [0.05, 0.62, 0.44],
  [-0.12, 0.66, 0.46],
] as const

function nearAntler([x, y, z]: Vec): number {
  let least = 9
  for (let i = 1; i < ANTLER.length; i++) {
    const a = ANTLER[i - 1]
    const b = ANTLER[i]
    if (!(a && b)) continue
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const
    const p = [x - a[0], y - a[1], Math.abs(z) - a[2]] as const
    const t = clamp(
      (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) /
        (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)
    )
    least = Math.min(
      least,
      Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t)
    )
  }
  return least
}

/** Antlers grow out from their tips' corners down to their foot. */
function findAntlers({ points, triangles }: RawMesh): Set<number> {
  const near = points.map(() => [] as number[])
  for (const [a, b, c] of triangles) {
    near[a]?.push(b, c)
    near[b]?.push(a, c)
    near[c]?.push(a, b)
  }
  const found = new Set<number>()
  const queue: number[] = []
  for (const [i, [, y, z]] of points.entries()) {
    if (y > 0.68 && Math.abs(z) > 0.25) queue.push(i)
  }
  while (queue.length > 0) {
    const i = queue.pop() ?? 0
    const point = points[i]
    if (found.has(i) || !point) continue
    const [x, y, z] = point
    const isHigh = y > 0.54 && Math.abs(z) > 0.24
    const isFoot = y > 0.4 && x < 0.3 && nearAntler(point) < 0.085
    if (!(isHigh || isFoot)) continue
    found.add(i)
    queue.push(...(near[i] ?? []))
  }
  return found
}

/** From the length of the dragon's head to the length of the koi's. */
const SHORTER = [
  [-2.4, -0.34],
  [-0.6, -0.16],
  [0.3, 0.24],
  [1.2, 0.68],
  [1.7, 0.9],
  [2.02, 1.03],
] as const

/** The skin of the koi's head where a ray from its middle leaves it. */
function koiSpot(clay: Clay, [x, y, z]: Vec): Vec {
  const kx = through(SHORTER, x)
  const middle = mix(0.24, -0.12, rise(0, 1.2, x)) - 0.632
  const ky = mix(0, -0.05, rise(0.3, 1, kx))
  const angle = Math.atan2(y - middle, z)
  const cy = Math.sin(angle)
  const cz = Math.cos(angle)
  let inside = 0
  let outside = 0.95
  if (clay(kx, ky, 0) > 0) return [kx, ky, 0]
  for (let i = 0; i < 26; i++) {
    const half = (inside + outside) / 2
    if (clay(kx, ky + cy * half, cz * half) < 0) inside = half
    else outside = half
  }
  return [kx, ky + cy * inside, cz * inside]
}

const SHADE_OF_CUT = 0.09

/** Corners on an edge that only one triangle has: where the mesh was cut. */
function edgeOf(triangles: RawMesh['triangles']): number[] {
  const seen = new Map<string, readonly [number, number, number]>()
  for (const [a, b, c] of triangles) {
    for (const [from, to] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const key = `${Math.min(from, to)} ${Math.max(from, to)}`
      seen.set(key, [from, to, (seen.get(key)?.[2] ?? 0) + 1])
    }
  }
  const lone = [...seen.values()].filter(([, , times]) => times === 1)
  return [...new Set(lone.flat())]
}

export interface HeadBake {
  shape: Shape
  /** For looking at it: where everything is once grown, and what it is. */
  points: Vec[]
  parts: number[]
  koi: Vec[]
  relief: number[]
}

export function bakeHead(raw: RawMesh): HeadBake {
  const cos = Math.cos(YAW)
  const sin = Math.sin(YAW)
  const turned = raw.points.map(
    ([x, y, z]): Vec => [x * cos + z * sin, y, z * cos - x * sin - OFF]
  )
  const straight = { points: turned, triangles: raw.triangles }
  const isNeck = turned.map((point) => {
    const [x, y] = point
    /** Under the mane, and the bare throat in front of the old neck. */
    const isThroat = y < -0.17 && x < 0.2 && x > -0.52
    return neckAt(point) < 1.12 || isThroat
  })
  const antlers = findAntlers(straight)
  const whole = largestOf(
    raw.triangles.filter(
      (triangle) => !triangle.some((corner) => isNeck[corner])
    )
  )
  /** Locks of the mane that touch an antler must not be pulled up with it. */
  const isTornOff = (triangle: readonly number[]) => {
    const own = triangle.filter((corner) => antlers.has(corner)).length
    const [x, y] = turned[triangle[0] ?? 0] ?? [0, 0]
    return own % 3 !== 0 && Math.hypot(x - 0.26, y - 0.42) > 0.13
  }
  const kept = largestOf(whole.filter((triangle) => !isTornOff(triangle)))
  const normals = normalsOf(straight)
  const { order, corners } = tidy(kept)
  const open = opennessOf({ points: turned, triangles: kept }, normals, 0.45)
  /** The cut to the old neck lies in the shade, so its corners never show. */
  const cut = edgeOf(whole).map((i) => turned[i] ?? [0, 0, 0])

  const skull = skullClay(0)
  const jaw = jawClay(0)
  const koiClay: Clay = (x, y, z) => Math.min(skull(x, y, z), jaw(x, y, z))

  const count = order.length
  const spots = new Int16Array(count * 3)
  const roots = new Int16Array(count * 3)
  const finals = new Int16Array(count * 3)
  const skins = new Int8Array(count * 4)
  const lasts = new Int8Array(count * 4)
  const folds = new Int8Array(count)
  const found: Omit<HeadBake, 'shape'> = {
    points: [],
    parts: [],
    koi: [],
    relief: [],
  }
  const unitsOf = ([x, y, z]: Vec): Vec => [
    (x - NAPE.x) * HEAD_SIZE,
    (y - NAPE.y) * HEAD_SIZE,
    z * HEAD_SIZE,
  ]
  for (const [i, corner] of order.entries()) {
    const point = turned[corner] ?? [0, 0, 0]
    const [x, y, z] = point
    const side = Math.sign(z) || 1
    let part: number = HEAD_PART.face
    let root: Vec = point
    if (antlers.has(corner)) {
      part = HEAD_PART.antler
      root = [
        0.24 + (x - 0.24) * 0.02,
        0.39 + (y - 0.39) * 0.02,
        side * 0.26 + (z - side * 0.26) * 0.02,
      ]
    } else if (x < 0.2) {
      part = HEAD_PART.mane
      const middle = 0.12
      const far = Math.hypot(y - middle, z) || 1
      const core = mix(0.12, 0.25, rise(-0.6, -0.1, x))
      const by = Math.min(1, core / far)
      root = [
        mix(x, 0.02, x < 0 ? 0.72 : 0),
        middle + (y - middle) * by,
        z * by,
      ]
    } else if (x > 0.36 && y < -0.52) {
      part = HEAD_PART.beard
      root = [0.6 + (x - 0.6) * 0.5, -0.5 + (y + 0.5) * 0.12, z * 0.55]
    }
    const down = Math.atan2(HINGE.y - y, Math.max(0.01, x - HINGE.x))
    const onJaw =
      part === HEAD_PART.mane || part === HEAD_PART.antler
        ? 0
        : rise(0.44, 0.66, down) * rise(0.2, 0.36, x + (y < -0.3 ? 0.06 : 0))
    const end = unitsOf(point)
    const start = unitsOf(root)
    const koi = koiSpot(koiClay, start)
    const koiWay = slopeOf(koiClay, ...koi)
    const relief = reliefAt(koiClay, koi, 0.12)
    const way = normals[corner] ?? [0, 1, 0]
    for (const axis of [0, 1, 2] as const) {
      spots[i * 3 + axis] = Math.round(koi[axis] * HEAD_SCALE)
      roots[i * 3 + axis] = Math.round(start[axis] * HEAD_SCALE)
      finals[i * 3 + axis] = Math.round((end[axis] - start[axis]) * HEAD_SCALE)
      skins[i * 4 + axis] = Math.round(koiWay[axis] * 127)
      lasts[i * 4 + axis] = Math.round(way[axis] * 127)
    }
    skins[i * 4 + 3] = Math.round(clamp(relief) * 127)
    lasts[i * 4 + 3] = part * 24 + Math.round(onJaw * 23)
    const toCut = Math.min(
      ...cut.map(([a, b, c]) => Math.hypot(x - a, y - b, z - c))
    )
    const light = (open[corner] ?? 1) * rise(0.02, SHADE_OF_CUT, toCut)
    folds[i] = Math.round(light * 127)
    found.points.push(end)
    found.parts.push(part + (onJaw > 0.5 ? 0.5 : 0))
    found.koi.push(koi)
    found.relief.push(light)
  }
  return {
    ...found,
    shape: {
      count,
      corners: new Uint16Array(corners),
      columns: [
        { wide: 3, data: spots },
        { wide: 3, data: roots },
        { wide: 3, data: finals },
        { wide: 4, data: skins },
        { wide: 4, data: lasts },
        { wide: 1, data: folds },
      ],
    },
  }
}

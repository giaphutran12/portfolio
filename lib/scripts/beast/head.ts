import {
  HEAD_PART,
  HEAD_SCALE,
  type Shape,
} from '@/components/effects/koi/drawing/packed-shapes'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { type Clay, reliefAt, slopeOf } from './clay'
import { asByte, shortColumn, wholeColumn } from './columns'
import { lengthOf, minus, nearestOnLine, ORIGIN } from './geometry'
import { largestOf, normalsOf, type RawMesh, type Triangle, tidy } from './glb'
import { koiHead } from './koi-head'
import { opennessOf } from './shade'

/** The mesh looks a little to one side, and stands off its middle. */
const YAW = (16 * Math.PI) / 180
const OFF = 0.08
/** The neck enters here, in the mesh's own size. One of it is this many units. */
const NAPE: Vec = [0.141, 0.28, 0]
const HEAD_SIZE = 2.43
const HINGE = { x: 0.4, y: -0.1 } as const
const LIGHT_REACH = 0.45
const SHADE_OF_CUT = 0.09
const RELIEF_REACH = 0.12
/** Steps of the part and of the jaw's share, together in one byte. */
const PART_STEP = 24
const JAW_STEPS = 23

type HeadPart = (typeof HEAD_PART)[keyof typeof HEAD_PART]
type Marks = readonly (readonly number[])[]

function readMarks(marks: Marks, at: number, column = 1): number {
  const next = marks.findIndex(([place = 0]) => at <= place)
  const to = marks.at(next) ?? []
  const from = next > 0 ? (marks[next - 1] ?? to) : to
  const [start = 0, end = 0] = [from[0], to[0]]
  const share = clamp((at - start) / (end - start || 1))
  return mix(from[column] ?? 0, to[column] ?? 0, share)
}

/** The neck that came with the mesh: its depth, middle (x, z) and half widths (x, z). */
// biome-ignore format: a table reads best in rows
const NECK = [
  [-0.02, -0.3, 0, 0.3, 0.36],
  [0.3, -0.38, -0.02, 0.29, 0.42],
  [0.55, -0.3, -0.02, 0.36, 0.43],
  [0.75, -0.22, -0.02, 0.38, 0.42],
  [1.02, -0.06, 0.1, 0.24, 0.34],
] as const
const NECK_ENDS_AT = 1.02

function isOldNeck([x, y, z]: Vec): boolean {
  const depth = -y
  if (depth < NECK[0][0]) return false
  if (depth > NECK_ENDS_AT) return true
  const [middleX = 0, middleZ = 0, halfX = 1, halfZ = 1] = [1, 2, 3, 4].map(
    (column) => readMarks(NECK, depth, column)
  )
  return Math.hypot((x - middleX) / halfX, (z - middleZ) / halfZ) < 1.12
}

const isBareThroat = ([x, y]: Vec) => y < -0.17 && x < 0.2 && x > -0.52

const ANTLER: readonly Vec[] = [
  [0.27, 0.36, 0.25],
  [0.16, 0.5, 0.33],
  [0.05, 0.62, 0.44],
  [-0.12, 0.66, 0.46],
]

const distanceToAntler = ([x, y, z]: Vec) =>
  Math.min(
    ...ANTLER.slice(1).map(
      (end, i) =>
        nearestOnLine([x, y, Math.abs(z)], ANTLER[i] ?? end, end).distance
    )
  )

const isAntlerTip = ([, y, z]: Vec) => y > 0.68 && Math.abs(z) > 0.25

const isAntler = (point: Vec) => {
  const [x, y, z] = point
  const isHigh = y > 0.54 && Math.abs(z) > 0.24
  return isHigh || (y > 0.4 && x < 0.3 && distanceToAntler(point) < 0.085)
}

/** Antlers grow out from their tips' corners down to their foot. */
function findAntlers({ points, triangles }: RawMesh): Set<number> {
  const neighbours = points.map((): number[] => [])
  for (const triangle of triangles) {
    for (const corner of triangle) neighbours[corner]?.push(...triangle)
  }
  const found = new Set<number>()
  const queue = [...points.keys()].filter((i) =>
    isAntlerTip(points[i] ?? ORIGIN)
  )
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    if (found.has(i) || !isAntler(points[i] ?? ORIGIN)) continue
    found.add(i)
    queue.push(...(neighbours[i] ?? []))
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
  const koiX = readMarks(SHORTER, x)
  const middle = mix(0.24, -0.12, rise(0, 1.2, x)) - 0.632
  const koiY = mix(0, -0.05, rise(0.3, 1, koiX))
  const angle = Math.atan2(y - middle, z)
  const spotAt = (far: number): Vec => [
    koiX,
    koiY + Math.sin(angle) * far,
    Math.cos(angle) * far,
  ]
  if (clay(...spotAt(0)) > 0) return spotAt(0)
  let inside = 0
  let outside = 0.95
  for (let i = 0; i < 26; i++) {
    const half = (inside + outside) / 2
    if (clay(...spotAt(half)) < 0) inside = half
    else outside = half
  }
  return spotAt(inside)
}

/** Corners on an edge that only one triangle has: where the mesh was cut. */
function cutCornersOf(triangles: readonly Triangle[]): number[] {
  const edges = new Map<string, { ends: number[]; times: number }>()
  for (const [a, b, c] of triangles) {
    for (const ends of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = ends.toSorted().join()
      edges.set(key, { ends, times: (edges.get(key)?.times ?? 0) + 1 })
    }
  }
  const lone = [...edges.values()].filter(({ times }) => times === 1)
  return [...new Set(lone.flatMap(({ ends }) => ends))]
}

function partOf([x, y]: Vec, isOnAntler: boolean): HeadPart {
  if (isOnAntler) return HEAD_PART.antler
  if (x < 0.2) return HEAD_PART.mane
  if (x > 0.36 && y < -0.52) return HEAD_PART.beard
  return HEAD_PART.face
}

function maneRootOf([x, y, z]: Vec): Vec {
  const middle = 0.12
  const far = Math.hypot(y - middle, z) || 1
  const core = mix(0.12, 0.25, rise(-0.6, -0.1, x))
  const share = Math.min(1, core / far)
  return [
    mix(x, 0.02, x < 0 ? 0.72 : 0),
    middle + (y - middle) * share,
    z * share,
  ]
}

function rootOf(point: Vec, part: HeadPart): Vec {
  const [x, y, z] = point
  if (part === HEAD_PART.mane) return maneRootOf(point)
  if (part === HEAD_PART.beard) {
    return [0.6 + (x - 0.6) * 0.5, -0.5 + (y + 0.5) * 0.12, z * 0.55]
  }
  if (part === HEAD_PART.face) return point
  const foot = (Math.sign(z) || 1) * 0.26
  return [
    0.24 + (x - 0.24) * 0.02,
    0.39 + (y - 0.39) * 0.02,
    foot + (z - foot) * 0.02,
  ]
}

function jawShareOf([x, y]: Vec, part: HeadPart): number {
  if (part === HEAD_PART.mane || part === HEAD_PART.antler) return 0
  const down = Math.atan2(HINGE.y - y, Math.max(0.01, x - HINGE.x))
  return rise(0.44, 0.66, down) * rise(0.2, 0.36, x + (y < -0.3 ? 0.06 : 0))
}

const inUnits = (point: Vec): Vec => {
  const [x, y, z] = minus(point, NAPE)
  return [x * HEAD_SIZE, y * HEAD_SIZE, z * HEAD_SIZE]
}

/** Where one corner of the dragon's head has its home on the koi. */
function bakeCorner(point: Vec, isOnAntler: boolean) {
  const part = partOf(point, isOnAntler)
  const root = inUnits(rootOf(point, part))
  const koi = koiSpot(koiHead, root)
  const koiWay = slopeOf(koiHead, koi)
  const relief = reliefAt(koiHead, koi, koiWay, RELIEF_REACH)
  const jawSteps = Math.round(jawShareOf(point, part) * JAW_STEPS)
  return {
    koi,
    root,
    reach: minus(inUnits(point), root),
    koiSkin: [...koiWay, relief].map(asByte),
    partCode: part * PART_STEP + jawSteps,
  }
}

function straighten({ points, triangles }: RawMesh): RawMesh {
  const cos = Math.cos(YAW)
  const sin = Math.sin(YAW)
  return {
    points: points.map(([x, y, z]) => [
      x * cos + z * sin,
      y,
      z * cos - x * sin - OFF,
    ]),
    triangles,
  }
}

function withoutNeck({ points, triangles }: RawMesh): Triangle[] {
  const isNeck = points.map((point) => isOldNeck(point) || isBareThroat(point))
  return largestOf(
    triangles.filter((triangle) => !triangle.some((corner) => isNeck[corner]))
  )
}

/** Locks of the mane that touch an antler must not be pulled up with it. */
function withoutTornLocks(
  triangles: Triangle[],
  points: readonly Vec[],
  antlers: ReadonlySet<number>
): Triangle[] {
  const isTorn = (triangle: Triangle) => {
    const onAntler = triangle.filter((corner) => antlers.has(corner)).length
    const [x, y] = points[triangle[0]] ?? ORIGIN
    return onAntler % 3 !== 0 && Math.hypot(x - 0.26, y - 0.42) > 0.13
  }
  return largestOf(triangles.filter((triangle) => !isTorn(triangle)))
}

/** The cut to the old neck lies in the shade, so its corners never show. */
function shadeOfCut(point: Vec, cut: readonly Vec[]) {
  const toCut = Math.min(...cut.map((edge) => lengthOf(minus(point, edge))))
  return rise(0.02, SHADE_OF_CUT, toCut)
}

export function bakeHead(raw: RawMesh): Shape {
  const mesh = straighten(raw)
  const { points } = mesh
  const antlers = findAntlers(mesh)
  const whole = withoutNeck(mesh)
  const triangles = withoutTornLocks(whole, points, antlers)
  const { order, corners } = tidy(triangles)
  const normals = normalsOf(mesh)
  const openness = opennessOf({ points, triangles }, normals, LIGHT_REACH)

  const cut = cutCornersOf(whole).map((corner) => points[corner] ?? ORIGIN)
  const baked = order.map((corner) =>
    bakeCorner(points[corner] ?? ORIGIN, antlers.has(corner))
  )
  const pick = (part: 'koi' | 'root' | 'reach') =>
    baked.map((corner) => corner[part])
  const finalSkins = order.map((corner, i) => [
    ...(normals[corner] ?? ORIGIN).map(asByte),
    baked[i]?.partCode ?? 0,
  ])
  return {
    count: order.length,
    corners: new Uint16Array(corners),
    columns: [
      shortColumn(pick('koi'), HEAD_SCALE),
      shortColumn(pick('root'), HEAD_SCALE),
      shortColumn(pick('reach'), HEAD_SCALE),
      wholeColumn(baked.map(({ koiSkin }) => koiSkin)),
      wholeColumn(finalSkins),
      wholeColumn(
        order.map((corner) => [
          asByte(
            (openness[corner] ?? 1) * shadeOfCut(points[corner] ?? ORIGIN, cut)
          ),
        ])
      ),
    ],
  }
}

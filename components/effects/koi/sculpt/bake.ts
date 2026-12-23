import { type Clay, slopeOf, type Vec } from './clay'
import { type HeadFile, SPOT_SCALE } from './file'
import { jawClay, skullClay } from './head'
import { partsAt } from './parts'
import { neighboursOf, reliefAt, type Skin, settle, wrap } from './skin'

export const STAGES = [0, 0.25, 0.5, 0.75, 1] as const
const STEPS_BETWEEN = 6
const RELIEF_REACH = 0.12
const SKULL = {
  from: [-0.6, -0.75, -0.85],
  to: [2.15, 1.05, 0.85],
  cell: 0.04,
} as const
const JAW = {
  from: [0, -0.8, -0.6],
  to: [2, 0.15, 0.6],
  cell: 0.043,
} as const

type ClayAt = (dragon: number) => Clay

interface Stage {
  points: Vec[]
  normals: Vec[]
  relief: number[]
}

const chance = (seed: number) => {
  const wild = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return wild - Math.floor(wild)
}

/** Follows the same corners from the dragon back to the koi. */
function stagesOf(clayAt: ClayAt, skin: Skin, steps: number): Stage[] {
  const near = neighboursOf(skin)
  const found: Stage[] = []
  for (let index = STAGES.length - 1; index >= 0; index--) {
    const to = STAGES[index] ?? 0
    const from = STAGES[index + 1]
    if (from !== undefined) {
      for (let step = 1; step <= steps; step++) {
        const dragon = from + ((to - from) * step) / steps
        settle(skin, clayAt(dragon), 1, 0.3, near)
      }
    }
    const clay = clayAt(to)
    found.unshift({
      points: [...skin.points],
      normals: skin.points.map(([x, y, z]) => slopeOf(clay, x, y, z)),
      relief: skin.points.map((spot) => reliefAt(clay, spot, RELIEF_REACH)),
    })
  }
  return found
}

interface Tuft {
  root: number
  way: Vec
  length: number
  width: number
  onJaw: boolean
}

interface Patch {
  count: number
  onJaw: boolean
  isIn: (spot: Vec) => boolean
  way: (spot: Vec) => Vec
  length: number
  width: number
}

const PATCHES: readonly Patch[] = [
  {
    count: 74,
    onJaw: false,
    isIn: ([x, y, z]) =>
      x > -0.32 && x < 0.42 && y > -0.36 && y < 0.3 && Math.abs(z) > 0.16,
    way: ([, y, z]) => [-1, y * 1.3 - 0.1, Math.sign(z) * 0.3],
    length: 0.62,
    width: 0.034,
  },
  {
    count: 34,
    onJaw: false,
    isIn: ([x, y, z]) => x > 0.1 && x < 0.82 && y > 0.44 && Math.abs(z) > 0.12,
    way: ([, , z]) => [-1, 0.62, Math.sign(z) * 0.25],
    length: 0.5,
    width: 0.036,
  },
  {
    count: 40,
    onJaw: true,
    isIn: ([x, y, z]) =>
      x > 0.12 && x < 0.62 && y > -0.52 && y < -0.1 && Math.abs(z) > 0.16,
    way: ([, , z]) => [-1, -0.34, Math.sign(z) * 0.3],
    length: 0.52,
    width: 0.034,
  },
  {
    count: 26,
    onJaw: true,
    isIn: ([x, y]) => x > 0.5 && x < 1.5 && y < -0.4,
    way: () => [-0.9, -0.7, 0],
    length: 0.27,
    width: 0.024,
  },
]

function tuftsOn(points: readonly Vec[], jawFrom: number, end: number): Tuft[] {
  const tufts: Tuft[] = []
  for (const [at, patch] of PATCHES.entries()) {
    const from = patch.onJaw ? jawFrom : 0
    const to = patch.onJaw ? end : jawFrom
    const spots: number[] = []
    for (let i = from; i < to; i++) {
      const point = points[i]
      if (point && patch.isIn(point)) spots.push(i)
    }
    for (let i = 0; i < patch.count && spots.length > 0; i++) {
      const wild = chance(at * 31 + i * 1.7)
      const root = spots[Math.floor(chance(at * 17 + i) * spots.length)] ?? 0
      const [x, y, z] = patch.way(points[root] ?? [0, 0, 0])
      const size = Math.hypot(x, y, z) || 1
      tufts.push({
        root,
        way: [x / size, y / size, z / size],
        length: patch.length * (0.55 + 0.75 * wild),
        width: patch.width * (0.7 + 0.6 * chance(at * 5 + i * 2.9)),
        onJaw: patch.onJaw,
      })
    }
  }
  return tufts
}

/** Sculpts the head at every stage. Takes a while, so it runs ahead of time. */
export function bakeHead(steps = STEPS_BETWEEN): HeadFile {
  const skull = wrap(skullClay(1), SKULL)
  const jaw = wrap(jawClay(1), JAW)
  const skullStages = stagesOf(skullClay, skull, steps)
  const jawStages = stagesOf(jawClay, jaw, steps)

  const triangles: number[] = []
  const kinds: number[] = []
  const onJaw: number[] = []
  const add = (
    skin: Pick<Skin, 'triangles'>,
    count: number,
    kind: number,
    isJaw: (corner: number) => boolean
  ) => {
    const base = kinds.length
    for (const [a, b, c] of skin.triangles) {
      triangles.push(a + base, b + base, c + base)
    }
    for (let i = 0; i < count; i++) {
      kinds.push(kind)
      onJaw.push(isJaw(i) ? 1 : 0)
    }
  }
  add(skull, skull.points.length, 0, () => false)
  add(jaw, jaw.points.length, 0, () => true)
  const clayEnd = kinds.length
  for (const part of partsAt(1)) {
    const { jaws } = part
    add(part, part.points.length, part.kind, (corner) =>
      jaws ? jaws[corner] === true : part.onJaw
    )
  }

  const count = kinds.length
  const stages = STAGES.map((dragon, index) => {
    const extra = partsAt(dragon)
    const points = [
      ...(skullStages[index]?.points ?? []),
      ...(jawStages[index]?.points ?? []),
      ...extra.flatMap((part) => part.points),
    ]
    const normals = [
      ...(skullStages[index]?.normals ?? []),
      ...(jawStages[index]?.normals ?? []),
      ...extra.flatMap((part) => part.normals),
    ]
    const relief = [
      ...(skullStages[index]?.relief ?? []),
      ...(jawStages[index]?.relief ?? []),
    ]
    const spots = new Int16Array(count * 3)
    const skins = new Int8Array(count * 4)
    for (let i = 0; i < count; i++) {
      const point = points[i] ?? [0, 0, 0]
      const normal = normals[i] ?? [0, 1, 0]
      for (const axis of [0, 1, 2] as const) {
        spots[i * 3 + axis] = Math.round(point[axis] * SPOT_SCALE)
        skins[i * 4 + axis] = Math.round(normal[axis] * 127)
      }
      skins[i * 4 + 3] = Math.round((relief[i] ?? 0.6) * 127)
    }
    return { spots, skins }
  })
  const final = [
    ...(skullStages.at(-1)?.points ?? []),
    ...(jawStages.at(-1)?.points ?? []),
  ]
  const tufts = tuftsOn(final, skull.points.length, clayEnd)
  const roots = new Uint16Array(tufts.map(({ root }) => root))
  const ways = new Int8Array(
    tufts.flatMap(({ way, length, width, onJaw: isJaw }) => [
      ...way.map((part) => Math.round(part * 127)),
      Math.round(length * 100),
      Math.round(width * 1000),
      isJaw ? 1 : 0,
    ])
  )
  return {
    stages,
    kinds: new Uint8Array(kinds),
    onJaw: new Uint8Array(onJaw),
    triangles: new Uint16Array(triangles),
    roots,
    ways,
  }
}

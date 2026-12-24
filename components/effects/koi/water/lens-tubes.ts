import type {
  AnimalBody,
  Rows,
} from '@/components/effects/koi/body/animal-body'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, mix, type Point } from '@/components/effects/koi/shared/numbers'

/** Places along one tube, from before the snout to the tip of the tail. */
export const SPOTS = 96
/** Rows a tube takes in the sheet: where it is, then how its skin moves. */
export const ROWS = 2
const HEAD_SPOTS = 16
/** Loose strokes of the brush stand out a little over the skin. */
const PAINTED = 1.08

/** Ahead of the neck, toward the back, half width: in units of the head. */
type Slice = readonly [ahead: number, up: number, half: number]

// biome-ignore format: a table reads best in rows
const KOI_HEAD: readonly Slice[] = [
  [1.25, 0, 0], [1.02, 0, 0.2], [0.74, 0, 0.36], [0.42, 0, 0.46],
  [0.1, 0, 0.5], [-0.3, 0, 0.53],
]
// biome-ignore format: a table reads best in rows
const DRAGON_HEAD: readonly Slice[] = [
  [2.6, -0.62, 0], [2.2, -0.56, 0.42], [1.6, -0.44, 0.66], [0.95, -0.3, 0.8],
  [0.35, -0.12, 0.78], [-0.3, 0, 0.62],
]

/** What the lens has to know about one place of a body. */
interface Spot {
  x: number
  y: number
  z: number
  half: number
}

/** The two entries of a list around `place`, and how far it is between them. */
function neighbours<Entry>(list: readonly Entry[], place: number) {
  const i = Math.min(list.length - 2, Math.floor(place))
  const from = list[i] as Entry
  const to = list[i + 1] as Entry
  return { from, to, share: place - i }
}

/** So many spots, each made from its share of the way, 0 to 1. */
const spotsAlong = (count: number, spotAt: (share: number) => Spot) =>
  Array.from({ length: count }, (_, i) => spotAt(i / (count - 1)))

/** One smooth slice of a head, `place` from 0 to 5. */
function headSlice(skull: number, place: number) {
  const { from, to, share } = neighbours(KOI_HEAD, place)
  const grown = neighbours(DRAGON_HEAD, place)
  const smooth = share * share * (3 - 2 * share)
  const at = (i: 0 | 1 | 2) =>
    mix(
      mix(from[i], grown.from[i], skull),
      mix(to[i], grown.to[i], skull),
      smooth
    )
  return { ahead: at(0), up: at(1), half: at(2) }
}

function headSpots({ head, growth }: AnimalBody): Spot[] {
  const { at, ahead, up, unit } = head.frame
  return Array.from({ length: HEAD_SPOTS }, (_, i) => {
    const place = (i / HEAD_SPOTS) * (KOI_HEAD.length - 1)
    const slice = headSlice(growth.skull, place)
    const along = (axis: 0 | 1 | 2) =>
      at[axis] + ahead[axis] * slice.ahead * unit + up[axis] * slice.up * unit
    return { x: along(0), y: along(1), z: along(2), half: slice.half * unit }
  })
}

/** It begins where the head ends, which is nearer the front on a long body. */
function trunkSpots(figure: AnimalBody): Spot[] {
  const { spine, growth } = figure
  const start = Math.min(0.4, 0.45 / growth.length)
  return spotsAlong(SPOTS - HEAD_SPOTS, (way) => {
    const down = mix(start, 1, way)
    const { from, to, share } = neighbours(spine, down * (spine.length - 1))
    const there = 1 - clamp(mix(from.faded, to.faded, share) * 1.6)
    return {
      x: mix(from.x, to.x, share),
      y: mix(from.y, to.y, share),
      z: mix(from.z, to.z, share),
      half: figure.halfAt(down) * PAINTED * there,
    }
  })
}

/**
 * Head and body as one round tube, `SPOTS` places long. The head leads, so
 * there is no seam where the neck begins.
 */
export const bodySpots = (figure: AnimalBody): Spot[] => [
  ...headSpots(figure),
  ...trunkSpots(figure),
]

/** A leg is a thin tube from the hip to the claws. It ends in nothing. */
function legSpots(
  figure: AnimalBody,
  shape: AnimalBody['shapes'][number]
): Spot[] {
  const half = figure.halfAt(figure.seatOf(shape.leg)) * shape.grown
  const { hip, knee, ankle, palm } = shape
  const joints = [
    { at: hip, thick: 0.42 },
    { at: knee, thick: 0.32 },
    { at: ankle, thick: 0.22 },
    { at: palm, thick: 0.4 },
    { at: shape.toes[1]?.tip ?? palm, thick: 0 },
  ]
  return spotsAlong(SPOTS, (way) => {
    const { from, to, share } = neighbours(joints, way * (joints.length - 1))
    return {
      x: mix(from.at[0], to.at[0], share),
      y: mix(from.at[1], to.at[1], share),
      z: mix(from.at[2], to.at[2], share),
      half: mix(from.thick, to.thick, share) * half,
    }
  })
}

/** Speed of the skin along the body, smoothed over about a tenth of a second. */
const SMOOTH = 0.16

/** How far the skin moved since `before`, toward the head. */
function slideOf(spots: readonly Spot[], i: number, before: Point): number {
  const { x, y } = spots[i] as Spot
  const near = spots[Math.max(0, i - 1)] as Spot
  const far = spots[Math.min(spots.length - 1, i + 1)] as Spot
  const dx = near.x - far.x
  const dy = near.y - far.y
  const size = Math.hypot(dx, dy) || 1
  return ((x - before.x) * dx + (y - before.y) * dy) / size
}

/** Writes one tube: x y z half, then speed along itself. */
function writeTube(
  { data, width }: Rows,
  before: Float32Array,
  row: number,
  spots: readonly Spot[],
  isNew: boolean
) {
  for (const [i, { x, y, z, half }] of spots.entries()) {
    const at = (row * width + i) * 4
    const below = at + width * 4
    const was = { x: before[at] ?? 0, y: before[at + 1] ?? 0 }
    const speed = slideOf(spots, i, was) / TICK
    data.set([x, y, z, half], at)
    data[below] = isNew ? 0 : mix(before[below] ?? 0, speed, SMOOTH)
  }
}

export interface Tubes {
  /** Heads with their bodies come first, then the legs. */
  bodies: number
  all: number
}

/**
 * Writes every body and every leg into the sheet, two rows each. `before` is
 * the sheet of the last tick: from it comes how fast the skin slides.
 */
export function writeTubes(
  sheet: Rows,
  before: Float32Array,
  figures: readonly AnimalBody[],
  most: number,
  isNew: boolean
): Tubes {
  const trunks = figures.slice(0, most).map(bodySpots)
  const legs = figures.flatMap((figure) =>
    figure.shapes.map((shape) => legSpots(figure, shape))
  )
  const tubes = [...trunks, ...legs].slice(0, most)
  for (const [i, spots] of tubes.entries()) {
    writeTube(sheet, before, i * ROWS, spots, isNew)
  }
  return { bodies: trunks.length, all: tubes.length }
}

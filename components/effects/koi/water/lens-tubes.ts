import type {
  AnimalBody,
  Rows,
} from '@/components/effects/koi/body/animal-body'
import { clamp, mix } from '@/components/effects/koi/shared/numbers'

/** Places along one tube, from before the snout to the tip of the tail. */
export const SPOTS = 96
/** Rows a tube takes in the sheet: where it is, then how its skin moves. */
export const ROWS = 2
const HEAD_SPOTS = 16
const LEG_SPOTS = 4
/** Loose strokes of the brush stand out a little over the skin. */
const PAINTED = 1.08
const SECOND = 60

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

/** One smooth value between the slices of a head, `place` from 0 to 5. */
function headAt(skull: number, place: number, which: 0 | 1 | 2): number {
  const i = Math.min(KOI_HEAD.length - 2, Math.floor(place))
  const at = (k: number) =>
    mix(KOI_HEAD[k]?.[which] ?? 0, DRAGON_HEAD[k]?.[which] ?? 0, skull)
  const t = place - i
  return mix(at(i), at(i + 1), t * t * (3 - 2 * t))
}

/** What the lens has to know about one place of a body. */
interface Spot {
  x: number
  y: number
  z: number
  half: number
}

/**
 * Head and body as one round tube, `SPOTS` places long. The head leads, so
 * there is no seam where the neck begins.
 */
export function bodySpots(figure: AnimalBody): Spot[] {
  const { head, spine, growth } = figure
  const { at, ahead, up, unit } = head.frame
  const spots: Spot[] = []
  for (let i = 0; i < HEAD_SPOTS; i++) {
    const place = (i / HEAD_SPOTS) * (KOI_HEAD.length - 1)
    const a = headAt(growth.skull, place, 0) * unit
    const b = headAt(growth.skull, place, 1) * unit
    spots.push({
      x: at[0] + ahead[0] * a + up[0] * b,
      y: at[1] + ahead[1] * a + up[1] * b,
      z: at[2] + ahead[2] * a + up[2] * b,
      half: headAt(growth.skull, place, 2) * unit,
    })
  }
  const start = Math.min(0.4, 0.45 / growth.length)
  const rest = SPOTS - HEAD_SPOTS
  for (let i = 0; i < rest; i++) {
    const share = mix(start, 1, i / (rest - 1))
    const place = share * (spine.length - 1)
    const k = Math.min(spine.length - 2, Math.floor(place))
    const from = spine[k]
    const to = spine[k + 1]
    if (!(from && to)) continue
    const t = place - k
    const gone = 1 - clamp(mix(from.faded, to.faded, t) * 1.6)
    spots.push({
      x: mix(from.x, to.x, t),
      y: mix(from.y, to.y, t),
      z: mix(from.z, to.z, t),
      half: figure.halfAt(share) * PAINTED * gone,
    })
  }
  return spots
}

/** A leg is a thin tube from the hip to the claws. It ends in nothing. */
function legSpots(figure: AnimalBody, leg: number): Spot[] {
  const shape = figure.shapes[leg]
  if (!shape) return []
  const half = figure.halfAt(figure.seatOf(shape.leg)) * shape.grown
  const { hip, knee, ankle, palm } = shape
  const claw = shape.toes[1]?.tip ?? palm
  const joints = [
    [hip, 0.42],
    [knee, 0.32],
    [ankle, 0.22],
    [palm, 0.4],
    [claw, 0],
  ] as const
  const spots: Spot[] = []
  for (let i = 0; i < SPOTS; i++) {
    const place = (i / (SPOTS - 1)) * LEG_SPOTS
    const k = Math.min(LEG_SPOTS - 1, Math.floor(place))
    const from = joints[k]
    const to = joints[k + 1]
    if (!(from && to)) continue
    const t = place - k
    spots.push({
      x: mix(from[0][0], to[0][0], t),
      y: mix(from[0][1], to[0][1], t),
      z: mix(from[0][2], to[0][2], t),
      half: mix(from[1], to[1], t) * half,
    })
  }
  return spots
}

/** Speed of the skin along the body, smoothed over about a tenth of a second. */
const SMOOTH = 0.16

/** Writes one tube: x y z half, then speed along itself. */
function write(
  { data, width }: Rows,
  before: Float32Array,
  row: number,
  spots: readonly Spot[],
  isNew: boolean
) {
  for (let i = 0; i < width; i++) {
    const spot = spots[i]
    const near = spots[Math.max(0, i - 1)]
    const far = spots[Math.min(spots.length - 1, i + 1)]
    if (!(spot && near && far)) continue
    const at = (row * width + i) * 4
    const below = at + width * 4
    const dx = near.x - far.x
    const dy = near.y - far.y
    const size = Math.hypot(dx, dy) || 1
    const moved =
      ((spot.x - (before[at] ?? 0)) * dx +
        (spot.y - (before[at + 1] ?? 0)) * dy) /
      size
    data[at] = spot.x
    data[at + 1] = spot.y
    data[at + 2] = spot.z
    data[at + 3] = spot.half
    data[below] = isNew ? 0 : mix(before[below] ?? 0, moved * SECOND, SMOOTH)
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
  let row = 0
  for (const figure of figures.slice(0, most)) {
    write(sheet, before, row * ROWS, bodySpots(figure), isNew)
    row += 1
  }
  const bodies = row
  for (const figure of figures) {
    for (let leg = 0; leg < figure.shapes.length && row < most; leg++) {
      write(sheet, before, row * ROWS, legSpots(figure, leg), isNew)
      row += 1
    }
  }
  return { bodies, all: row }
}

import {
  ACROSS,
  at,
  type Cloth,
  CORD,
  DOWN,
  eachPoint,
  LENGTH,
  RING,
  TIED,
} from './cloth'
import { LOOKS_UP } from './flag-shader'
import { mix } from './numbers'
import { finely, smoother } from './smooth'
import { between, lengthOf, NUMBERS, pointAt, type Vector } from './vector'

const WIDE = finely(ACROSS)
const HIGH = finely(DOWN)
const CLOTH_POINTS = WIDE * HIGH

/** Bits of cord, each a band of a few points: around the pole, and the slack one. */
const CORD_POINTS = 9
const CORD_WIDE = 0.008
const CORDS = TIED.length + 1
const ALL_POINTS = CLOTH_POINTS + CORDS * CORD_POINTS * 2
/** A tie passes in front of the pole, so far towards the eye. */
const IN_FRONT = 0.4

const smooth = smoother(ACROSS, DOWN)

/** Every grid square as two triangles, front side to the viewer. */
function gridCorners(first: number, wide: number, high: number): number[] {
  const all: number[] = []
  eachPoint(wide - 1, high - 1, (across, down) => {
    const i = first + down * wide + across
    all.push(i, i + 1, i + wide, i + 1, i + wide + 1, i + wide)
  })
  return all
}

const firstOfCord = (cord: number) => CLOTH_POINTS + cord * CORD_POINTS * 2

export const CORNERS = Uint16Array.from([
  ...gridCorners(0, WIDE, HIGH),
  ...Array.from({ length: CORDS }, (_, cord) =>
    gridCorners(firstOfCord(cord), 2, CORD_POINTS)
  ).flat(),
])

/** The spot of each point on the flat flag. The third number is 0 on cloth, and 1 to 2 from edge to edge of a cord. */
export function flatPlaces(): Float32Array {
  const all: number[] = []
  eachPoint(WIDE, HIGH, (across, down) => {
    all.push((across / (WIDE - 1)) * LENGTH, down / (HIGH - 1), 0)
  })
  eachPoint(2, CORDS * CORD_POINTS, (edge) => all.push(0, 0, 1 + edge))
  return Float32Array.from(all)
}

function cordBetween(from: Vector, to: Vector, sag: number): number[] {
  const [x, y] = between(from, to)
  const long = Math.hypot(x, y) || 1
  const all: number[] = []
  eachPoint(2, CORD_POINTS, (edge, down) => {
    const share = down / (CORD_POINTS - 1)
    const side = (edge * 2 - 1) * (CORD_WIDE / long)
    all.push(
      mix(from[0], to[0], share) - y * side,
      mix(from[1], to[1], share) + sag * 4 * share * (1 - share) + x * side,
      mix(from[2], to[2], share)
    )
  })
  return all
}

function tieAt(knot: Vector): number[] {
  const y = knot[1] + IN_FRONT * LOOKS_UP
  return cordBetween(
    [knot[0], y, IN_FRONT],
    [knot[0] + 0.058, y + 0.012, IN_FRONT],
    0.006
  )
}

function slackCordAt(corner: Vector): number[] {
  const apart = lengthOf(between(corner, RING))
  return cordBetween(corner, RING, Math.max(0, CORD - apart) * 0.55)
}

/** The net one sees: the cloth rounded off, and after its points the cords. */
export class FlagNet {
  readonly points = new Float32Array(ALL_POINTS * NUMBERS)
  readonly normals = new Float32Array(ALL_POINTS * NUMBERS)

  follow(cloth: Cloth) {
    smooth(cloth.points, this.points)
    smooth(cloth.normals, this.normals)
    const knotAt = (down: number) =>
      pointAt(cloth.points, at(0, down) * NUMBERS)
    const cords = [
      ...TIED.map((down) => tieAt(knotAt(down))),
      slackCordAt(knotAt(DOWN - 1)),
    ]
    this.points.set(cords.flat(), CLOTH_POINTS * NUMBERS)
  }
}

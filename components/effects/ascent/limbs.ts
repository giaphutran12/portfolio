import type { Motion } from './motion'
import { ease, type Growth, mix, type Point, type Ring, unit } from './spine'

type Vector = [number, number]
type Limb = {
  socket: number
  offset: Vector
  upper: Vector
  lower: Vector
  fingers: Vector[]
  size: number
}
// Rest vectors in the picture plane. Bend is signed, with the elbow on
// one side of the shoulder-wrist line throughout its range of motion.
export const limbs: Limb[] = [
  {
    socket: 6.86,
    offset: [15, -38],
    upper: [-142, 47],
    lower: [157, 162],
    fingers: [
      [-82, 42],
      [-16, 63],
      [59, 60],
      [128, 3],
    ],
    size: 1,
  },
  {
    socket: 4.24,
    offset: [83, -48],
    upper: [88, 18],
    lower: [73, -12],
    fingers: [
      [-16, 53],
      [52, 22],
      [78, -30],
      [22, -71],
    ],
    size: 0.78,
  },
  {
    socket: 26,
    offset: [-20, -30],
    upper: [17, 86],
    lower: [148, -14],
    fingers: [
      [6, -63],
      [61, -92],
      [95, -63],
      [88, -16],
    ],
    size: 0.69,
  },
  {
    socket: 28.1,
    offset: [-11, 13],
    upper: [62, 28],
    lower: [-31, 153],
    fingers: [
      [-56, 35],
      [39, 59],
      [95, 15],
      [51, -18],
    ],
    size: 0.68,
  },
]
const angle = ([x, y]: Vector) => Math.atan2(y, x)
const limit = (x: number, min: number, max: number) =>
  Math.max(min, Math.min(max, x))
const rotate = (p: Point, a: number, d: number) => ({
  x: p.x + d * Math.cos(a),
  y: p.y + d * Math.sin(a),
})
const delta = (v: Vector) => Math.hypot(...v)
export function socket(rings: Ring[], station: number) {
  const i = rings.findIndex((r) => r.station >= station)
  if (i <= 0) return rings[0]!
  const a = rings[i - 1]!
  const b = rings[i]!
  const f = (station - a.station) / (b.station - a.station)
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
}
// Signed distances on the flight rail, with screen-relative sweeps
// measured from down. Lead and trailing limbs scull at different beats.
// This avoids a 180-degree normal flip whenever a coil turns vertical.
type Keys = [number, number][]
const fore: Keys = [
  [-525, -0.8],
  [-215, -0.27],
  [-23, -0.07],
  [144, 0.44],
  [248, 0.02],
  [355, -0.344],
  [401, -0.23],
  [454, 0.67],
  [550, 0.28],
]
const farFore: Keys = [
  [-445, -0.78],
  [-192, -0.19],
  [42, 0.16],
  [158, -0.2],
  [254, -0.6],
  [341, -0.46],
]
const hind: Keys = [
  [-475, -0.82],
  [-320, -0.63],
  [-125, 0.14],
  [92, 0.36],
  [236, 0.1],
  [350, -0.27],
  [435, -0.43],
  [556, -0.63],
  [633, -0.49],
  [748, 0.56],
  [912, -0.47],
  [1540, -0.4],
  [1990, -0.35],
  [2350, 0.42],
]
const farHind: Keys = [
  [-511, -0.69],
  [-272, -0.1],
  [-33, 0.5],
  [210, 0.64],
  [339, 0.39],
  [482, 0.04],
  [554, -0.17],
  [664, 0.7],
  [747, 0.5],
  [991, -0.37],
  [1700, -0.36],
  [2340, 0.58],
]
const sideView = [fore, farFore, hind, farHind]
const upright: Keys = [
  [-402, -0.8],
  [-166, -0.72],
  [52, -0.57],
  [162, -0.73],
  [255, -0.68],
  [413, 0.44],
  [540, -0.08],
  [714, -0.67],
  [1120, -0.68],
  [1760, -0.4],
  [2140, -0.31],
]
function sweep(keys: Keys, at: number) {
  for (let n = 1; n < keys.length; n++) {
    const [b, right] = keys[n]!
    if (at <= b) {
      const [a, left] = keys[n - 1]!
      return mix(left, right, ease(a, b, at))
    }
  }
  return keys.at(-1)![1]
}
export function articulate(
  rings: Ring[],
  g: Growth,
  motion: Motion,
  tall: boolean
) {
  const base = tall ? 0.343 : unit
  return limbs.map((leg, i) => {
    const t = g.legs[i]!
    const root = socket(rings, leg.socket)
    const nearest = rings.find((r) => r.station >= leg.socket) ?? rings[0]!
    const fly =
      i < 2 ? ease(0.0001, 0.036, g.flight) : ease(0.024, 0.075, g.flight)
    const scale = base * mix(1, nearest.r / (i < 2 ? 49 : 34), fly)
    const normal = Math.atan2(-nearest.ny, -nearest.nx)
    const axis = Math.atan2(
      leg.upper[1] + leg.lower[1],
      leg.upper[0] + leg.lower[0]
    )
    const rest = tall ? Math.PI / 2 : 0
    const reach = limit(motion.legs[i]!.value, -1, 1)
    // Lower, then stream aft. Screen down is the centre of the banking
    // envelope, not the changing normal of a loop in the flight path.
    const pair = i === 0 || i === 3 ? 1 : -1
    const direction = tall
      ? sweep(upright, nearest.route) + pair * 0.105
      : sweep(sideView[i]!, nearest.route)
    const aim = Math.PI / 2 - limit(direction, -0.673, 0.673)
    const roll = mix(rest, aim - axis, fly)
    const fold = (1 - t) ** 2
    const swing =
      (i === 3 ? -1 : 1) * (reach * (0.043 + 0.054 * fly) + 0.25 * fold)
    const bend =
      (i === 3 ? -1 : 1) * (-0.34 * fold + (0.067 + 0.062 * fly) * reach)
    const opening = 1 - ease(0.12, 1, t)
    const pin = rotate(root, rest + angle(leg.offset), base * delta(leg.offset))
    const emerge = rotate(
      root,
      normal,
      nearest.r * (1.039 - 0.056 * ease(0, 0.22, t))
    )
    const boost = [0.125, 0, 0.64, 0.05][i]!
    const home = opening + boost * (1 - opening)
    const clearance =
      i === 0
        ? 0.54 - 0.29 * (1 - ease(60, 230, Math.abs(nearest.route)))
        : 0.55
    const trailing = rotate(root, aim, nearest.r * clearance)
    const shoulder = {
      x: mix(mix(pin.x, emerge.x, home), trailing.x, fly),
      y: mix(mix(pin.y, emerge.y, home), trailing.y, fly),
    }
    const flex =
      limit(reach * 0.091, -0.097, 0.097) + fly * (i === 1 ? 0.14 : 0)
    const upper = t
    const lower = t
    const upperAngle = roll + angle(leg.upper) + swing
    const lowerAngle = roll + angle(leg.lower) + swing + bend
    const elbow = rotate(shoulder, upperAngle, scale * delta(leg.upper) * upper)
    // On a vertical turn a claw crosses the silhouette in projection.
    // Scull on the camera side of the tube, not through its centre.
    // Orthographic depth is also the separation of wrist and cast shadow.
    const rootDepth = nearest.depth + nearest.r
    const wrist = {
      ...rotate(elbow, lowerAngle, scale * delta(leg.lower) * lower),
      z: rootDepth + scale * t * (42 + 70 * ease(0, 0.008, g.flight)),
    }

    const spread = t * (0.56 + 0.44 * t)
    const claw = spread * (0.68 + 0.32 * g.claw)
    const fingers = leg.fingers.map((v, j) => {
      const side = j < 2 ? 1 : -1
      const curl =
        limit(0.1 * reach - 0.18 * (1 - spread), -0.22, 0.1) - 0.112 * fly
      const a = roll + angle(v) + flex + swing + bend + side * curl
      const d = scale * delta(v) * spread
      const knuckle = rotate(wrist, a + side * 0.13, d * 0.54)
      const toe = rotate(knuckle, a - side * (0.15 + 0.108 * fly), d * 0.46)
      const nail =
        a +
        side * limit(0.07 * reach + 0.11, 0.02, 0.23) +
        (i === 1 ? 0.45 : 0) +
        (i === 1 && j === 0 ? 0.52 : 0) +
        (v[0] < 0 ? -1 : 1) * fly * 0.47
      // The two outer hooks turn in towards the palm.
      const hook = v[0] < 0 ? -1 : 1
      const tip = rotate(
        toe,
        nail + hook * Math.atan2(54, 36),
        scale * leg.size * Math.hypot(36, 54) * claw
      )
      return { knuckle, toe, tip, nail, hook }
    })
    return {
      scale: scale * t,
      swing: roll + swing,
      bend,
      index: i,
      shoulder,
      elbow,
      wrist,
      fingers,
      upper,
      lower,
      spread,
      claw,
      // The return is in the shade. Only the raised muscle catches extra ink.
      light: nearest.light + 0.21 * (1 - nearest.light),
      socket: nearest,
      fly,
      size: scale * leg.size,
    }
  })
}
export type Chain = ReturnType<typeof articulate>[number]

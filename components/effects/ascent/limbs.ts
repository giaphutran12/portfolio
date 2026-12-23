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
  light: number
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
    light: 1.04,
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
    light: 1.01,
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
    light: 0.93,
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
    light: 0.86,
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
    const fly = ease(0.002, 0.024, g.flight)
    const scale =
      base * mix(1, limit(nearest.r / (i < 2 ? 82 : 66), 0.41, 0.81), fly)
    const normal = Math.atan2(-nearest.ny, -nearest.nx)
    const axis = Math.atan2(
      leg.upper[1] + leg.lower[1],
      leg.upper[0] + leg.lower[0]
    )
    const rest = tall ? Math.PI / 2 : 0
    const change = normal - axis - rest
    const roll = rest + fly * Math.atan2(Math.sin(change), Math.cos(change))
    const reach = limit(motion.legs[i]!.value, -1, 1)
    const fold = (1 - t) ** 2
    const swing =
      (i === 3 ? -1 : 1) * (reach * (0.043 + 0.087 * fly) + 0.25 * fold) +
      0.06 * fly
    const bend =
      (i === 3 ? -1 : 1) * (-0.34 * fold + (0.067 + fly * 0.09) * reach)
    const opening = mix(1 - ease(0.12, 1, t), 0.702, fly)
    const pin = rotate(
      root,
      roll + angle(leg.offset),
      scale * delta(leg.offset)
    )
    const emerge = rotate(
      root,
      normal,
      nearest.r * (1.033 - 0.05 * ease(0, 0.22, t) * (1 - fly) + 0.063 * fly)
    )
    const boost = [0.125, 0, 0.64, 0.05][i]! * (1 - fly)
    const shoulder = {
      x: mix(pin.x, emerge.x, opening + boost * (1 - opening)),
      y: mix(pin.y, emerge.y, opening + boost * (1 - opening)),
    }
    const flex = limit(reach * 0.091, -0.097, 0.097)
    const upper = t
    const lower = t
    const upperAngle = roll + angle(leg.upper) + swing
    const lowerAngle = roll + angle(leg.lower) + swing + bend
    const elbow = rotate(shoulder, upperAngle, scale * delta(leg.upper) * upper)
    const wrist = rotate(elbow, lowerAngle, scale * delta(leg.lower) * lower)
    const spread = t * (0.56 + 0.44 * t)
    const claw = spread * (0.68 + 0.32 * g.claw)
    const fingers = leg.fingers.map((v, j) => {
      const side = j < 2 ? 1 : -1
      const curl = limit(0.1 * reach - 0.18 * (1 - spread), -0.22, 0.1)
      const a = roll + angle(v) + flex + swing + bend + side * curl
      const d = scale * delta(v) * spread
      const knuckle = rotate(wrist, a + side * 0.13, d * 0.54)
      const toe = rotate(knuckle, a - side * 0.15, d * 0.46)
      const nail =
        a +
        side * limit(0.07 * reach + 0.11, 0.02, 0.23) +
        (i === 1 ? 0.45 : 0) +
        (i === 1 && j === 0 ? 0.52 : 0)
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
      light: mix(leg.light, 0.29 + 0.86 * nearest.light, fly),
      size: scale * leg.size,
    }
  })
}
export type Chain = ReturnType<typeof articulate>[number]

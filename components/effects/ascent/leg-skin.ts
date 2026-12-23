import type { Ink } from './ink'
import type { Chain } from './limbs'
import type { Mesh, Tile } from './mesh'
import { ease, mix, type Point } from './spine'

// Paired sides of a tube, in the rest plane of each leg. A radial
// offset from a centreline would fold over on the inside of the knee.
// Instead the inner rail takes the shortcut and the outer rail wraps
// around it. Both are bound to the very same two bones as the toes.
type Section = [number, number, number, number]
export type Cut = {
  hip: [number, number]
  knee: [number, number]
  bend: number
  rails: Section[]
}
export const cuts: Cut[] = [
  {
    hip: [267, 122],
    knee: [125, 169],
    bend: 5,
    rails: [
      [329, 61, 329, 61],
      [292, 35, 337, 110],
      [220, 46, 307, 157],
      [159, 82, 249, 181],
      [95, 115, 205, 176],
      [66, 164, 181, 162],
      [95, 213, 204, 180],
      [152, 237, 232, 216],
      [207, 268, 257, 254],
      [242, 308, 281, 289],
      [258, 344, 306, 318],
    ],
  },
  {
    hip: [-84, 457],
    knee: [4, 475],
    bend: 4,
    rails: [
      [-131, 440, -131, 440],
      [-111, 392, -123, 493],
      [-61, 410, -71, 526],
      [-34, 432, -25, 532],
      [-6, 445, 9, 517],
      [16, 446, 36, 500],
      [39, 452, 54, 489],
      [75, 444, 80, 482],
    ],
  },
  {
    hip: [253, 124],
    knee: [270, 210],
    bend: 5,
    rails: [
      [186, 80, 186, 80],
      [185, 123, 226, 47],
      [210, 158, 288, 68],
      [240, 171, 326, 115],
      [246, 194, 311, 158],
      [240, 218, 291, 182],
      [264, 239, 318, 181],
      [307, 227, 348, 172],
      [355, 211, 376, 176],
      [387, 213, 397, 180],
      [420, 211, 419, 178],
    ],
  },
  {
    hip: [350, 513],
    knee: [412, 541],
    bend: 4,
    rails: [
      [313, 427, 313, 427],
      [336, 424, 295, 526],
      [364, 443, 327, 557],
      [417, 471, 357, 546],
      [445, 508, 379, 545],
      [438, 551, 359, 553],
      [398, 587, 323, 568],
      [352, 606, 296, 601],
      [343, 623, 294, 633],
      [366, 649, 323, 654],
      [396, 682, 365, 705],
    ],
  },
]

// A single material for the entire leg, from the lit crown of the
// haunch through the compressed scales in the fold to the tendons.
export function legInk(b: Ink) {
  return b.tile(288, 648, 0, 0, () => {
    const { c, rand } = b
    c.fillStyle = '#d4cfc5'
    c.fillRect(0, 0, 288, 648)
    for (let row = 26; row >= -2; row--) {
      const y = row * 26
      const count = 8 - 3 * ease(146, 540, y)
      const step = 288 / count
      for (let k = -1; k < count + 2; k++) {
        const x = step * (k + (row % 2) * 0.5)
        c.save()
        c.translate(x, y + rand() * 5)
        c.scale(step / 40, 1.17)
        c.rotate(0.21 * (x / 144 - 1))
        const d = 'M-22 -16 Q-26 9 -16 20 L-10 23 Q2 35 14 20 Q24 16 21 -20Z'
        b.path(
          d,
          b.gradient(8, -10, 0, 27, 172, 226, 242, 250),
          67,
          1.7 + rand()
        )
        b.path('M-20 12 Q-12 28 8 26 L-1 30 L-13 27 L-9 26 Q-20 22 -20 12', 88)
        b.path('M21 5 Q11 20 4 21 L11 15 L6 17 Q15 10 21 5', 184)
        for (let n = 0; n < 12; n++)
          b.oval(
            rand() * 31 - 16,
            rand() * 24 - 7,
            0.55,
            rand() * 6,
            rand() < 0.7 ? 244 : 138,
            0.32
          )
        c.restore()
      }
    }
    for (let j = 0; j < 1400; j++) {
      const x = rand() ** 2 * 110
      b.oval(
        rand() < 0.5 ? x : 288 - x,
        rand() * 648,
        0.4 + rand() * 1.3,
        rand() * 15,
        rand() < 0.44 ? 76 : 206,
        0.17
      )
    }
  })
}
function spline(a: number, b: number, c: number, d: number, t: number) {
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  )
}
function bone(origin: Point, angle: number, scale: number) {
  const x = Math.cos(angle) * scale
  const y = Math.sin(angle) * scale
  return (u: number, v: number) => ({
    x: origin.x + u * x - v * y,
    y: origin.y + v * x + u * y,
  })
}
export function skin(m: Mesh, tile: Tile, leg: Chain) {
  const cut = cuts[leg.index]!
  const { hip, knee, rails, bend } = cut
  const start = bone(leg.shoulder, leg.swing, leg.scale)
  const end = bone(leg.elbow, leg.swing + leg.bend, leg.scale)
  const columns = 16
  const count = (rails.length - 1) * 5
  for (let j = 0; j <= count; j++) {
    const f = j / 5
    const i = Math.min(rails.length - 2, Math.floor(f))
    const blend = ease(bend - 1, bend + 1, f)
    function rail(k: 0 | 1 | 2 | 3) {
      return spline(
        rails[Math.max(0, i - 1)]![k],
        rails[i]![k],
        rails[i + 1]![k],
        rails[Math.min(i + 2, rails.length - 1)]![k],
        f - i
      )
    }
    function side(x: number, y: number) {
      const a = start(x - hip[0], y - hip[1])
      const b = end(x - knee[0], y - knee[1])
      return { x: mix(a.x, b.x, blend), y: mix(a.y, b.y, blend) }
    }
    const a = side(rail(0), rail(1))
    const b = side(rail(2), rail(3))
    const t = j / count
    const crease = Math.exp(-((f - bend) ** 2) * 1.6)
    const flex = Math.sin(t * Math.PI)
    for (let k = 0; k <= columns; k++) {
      const v = k / columns
      const across = v * Math.PI
      const q = 0.5 - 0.5 * Math.cos(across)
      const normal = Math.sin(across)
      const shadow = leg.index === 2 ? 1 - q : q
      const inner = leg.index === 3 ? 1 - q : q
      const x = mix(a.x, b.x, q)
      const y = mix(a.y, b.y, q)
      // A single surface at the socket: leave the first rings open.
      // Through the first 40% of the thigh the deformed torso below
      // supplies the actual scale direction, colour and relief.
      const thigh = f / bend
      // The trailing hock turns across the upright coil. At this
      // socket the entry is the long rail as well as the end ring.
      const entry = leg.index === 3 ? 0.34 * (1 - ease(0, 0.48, q)) : 0
      const intoLeg = ease(0.105, 0.48, thigh + 0.07 * (shadow - 0.5) - entry)
      const rear = ease(0.34, 0.92, shadow)
      const border = ease(
        0.68 - 0.4 * rear,
        0.92 - 0.32 * rear,
        thigh - entry * 0.4
      )
      const rim = 1 - ease(0, 0.12, normal)
      const form =
        1.03 + intoLeg * (-0.54 + 0.58 * normal + 0.42 * (0.5 - shadow))
      const fold = 1 - 0.93 * crease * inner ** 3
      const tone =
        leg.index === 0 ? 1 - 0.104 * (1 - ease(0.35, 0.94, thigh)) : 1
      const light = leg.light * form * fold * tone * (1 - 0.86 * border * rim)
      const alpha = intoLeg * (1 - (1 - border) * (1 - ease(0, 0.62, normal)))
      const h =
        t * (0.69 + 0.31 * ease(0, 0.85, thigh)) +
        0.019 * normal * flex +
        0.022 * crease * (0.5 - q)
      const n = m.used
      m.point(
        x,
        y,
        tile.x +
          3 +
          (0.5 + (v - 0.5) * (0.68 + 0.32 * ease(0, 0.89, thigh))) *
            (tile.w - 6),
        tile.y + 4 + h * (tile.h - 8),
        light,
        alpha
      )
      if (k && j) m.quad(n - columns - 2, n - columns - 1, n - 1, n)
    }
  }
}

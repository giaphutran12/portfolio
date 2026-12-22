import type { Coat } from './anatomy'
import { HEAD_REACH } from './anatomy'
import { mix, type Point, rise } from './numbers'

export const HEAD_PIXELS = 512

type Context = CanvasRenderingContext2D
type Spot = readonly [x: number, y: number]

/** Colours here are data: red is `light`, green is `warm`, blue is glow. */
function ink(light: number, warm: number, alpha = 1, glow = 0): string {
  const byte = (value: number) =>
    Math.round(Math.max(0, Math.min(1, value)) * 255)
  return `rgb(${byte(light)} ${byte(warm)} ${byte(glow)} / ${alpha})`
}

function smoothPath(context: Context, spots: readonly Spot[], isClosed = true) {
  const at = (index: number): Point => {
    const count = spots.length
    const place = isClosed
      ? (index + count) % count
      : Math.max(0, Math.min(count - 1, index))
    const [x, y] = spots[place] ?? [0, 0]
    return { x, y }
  }
  const last = isClosed ? spots.length : spots.length - 1
  context.beginPath()
  context.moveTo(at(0).x, at(0).y)
  for (let i = 0; i < last; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    context.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y
    )
  }
  if (isClosed) context.closePath()
}

/** A line that swells and thins like a brush. */
function brush(
  context: Context,
  spots: readonly Spot[],
  from: number,
  to: number,
  colour: string
) {
  const steps = 26
  const at = (share: number): Point => {
    const place = share * (spots.length - 1)
    const index = Math.min(spots.length - 2, Math.floor(place))
    const t = place - index
    const [x1, y1] = spots[index] ?? [0, 0]
    const [x2, y2] = spots[index + 1] ?? [x1, y1]
    const [x0, y0] = spots[index - 1] ?? [2 * x1 - x2, 2 * y1 - y2]
    const [x3, y3] = spots[index + 2] ?? [2 * x2 - x1, 2 * y2 - y1]
    const blend = (a: number, b: number, c: number, d: number) =>
      0.5 *
      (2 * b +
        (c - a) * t +
        (2 * a - 5 * b + 4 * c - d) * t * t +
        (3 * b - a - 3 * c + d) * t * t * t)
    return { x: blend(x0, x1, x2, x3), y: blend(y0, y1, y2, y3) }
  }
  const left: Point[] = []
  const right: Point[] = []
  for (let step = 0; step <= steps; step++) {
    const share = step / steps
    const here = at(share)
    const ahead = at(Math.min(1, share + 0.01))
    const behind = at(Math.max(0, share - 0.01))
    const size = Math.hypot(ahead.x - behind.x, ahead.y - behind.y) || 1
    const half = mix(from, to, share) * Math.min(1, Math.sqrt(share * 9) + 0.1)
    const nx = (-(ahead.y - behind.y) / size) * half
    const ny = ((ahead.x - behind.x) / size) * half
    left.push({ x: here.x + nx, y: here.y + ny })
    right.unshift({ x: here.x - nx, y: here.y - ny })
  }
  context.beginPath()
  for (const [index, spot] of [...left, ...right].entries()) {
    if (index === 0) context.moveTo(spot.x, spot.y)
    else context.lineTo(spot.x, spot.y)
  }
  context.closePath()
  context.fillStyle = colour
  context.fill()
}

function morph(koi: readonly Spot[], dragon: readonly Spot[], share: number) {
  return koi.map(([x, y], index): Spot => {
    const [dx, dy] = dragon[index] ?? [x, y]
    return [mix(x, dx, share), mix(y, dy, share)]
  })
}

/** Right half of the outline, from the neck round to the tip of the nose. */
const KOI_FACE: readonly Spot[] = [
  [-0.6, 0.94],
  [0, 0.91],
  [0.42, 0.82],
  [0.76, 0.66],
  [1.02, 0.46],
  [1.18, 0.26],
  [1.24, 0.09],
]
const DRAGON_FACE: readonly Spot[] = [
  [-0.7, 0.5],
  [-0.1, 0.78],
  [0.46, 0.96],
  [1.02, 0.78],
  [1.46, 0.5],
  [1.9, 0.56],
  [2.16, 0.24],
]

const ANTLER: readonly Spot[] = [
  [0.5, 0.34],
  [-0.2, 0.82],
  [-1.05, 1.62],
  [-2.05, 2.1],
  [-3.2, 1.86],
]
const PRONGS: readonly (readonly Spot[])[] = [
  [
    [-0.4, 0.98],
    [-0.42, 1.72],
    [-0.86, 2.36],
  ],
  [
    [-1.35, 1.8],
    [-1.62, 2.5],
    [-2.25, 3.02],
  ],
  [
    [-1.0, 1.55],
    [-1.7, 1.38],
    [-2.35, 1.02],
  ],
]

const flip = (spots: readonly Spot[], side: number) =>
  spots.map(([x, y]): Spot => [x, y * side])

/** Paints the head from above, nose to the right. */
export function paintHead(context: Context, dragon: number, coat: Coat) {
  const scale = HEAD_PIXELS / (HEAD_REACH * 2)
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, HEAD_PIXELS, HEAD_PIXELS)
  context.setTransform(scale, 0, 0, scale, HEAD_PIXELS / 2, HEAD_PIXELS / 2)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  const antlers = rise(0.28, 0.92, dragon)
  const beard = rise(0.2, 0.85, dragon)
  if (beard > 0.02) {
    paintBeard(context, beard)
    paintEars(context, beard)
  }
  paintFace(context, dragon, coat)
  if (antlers > 0.02) paintAntlers(context, antlers)
  paintMuzzle(context, dragon)
  paintEyes(context, dragon)
}

function paintAntlers(context: Context, grown: number) {
  for (const side of [-1, 1]) {
    const shrink = (spots: readonly Spot[]) =>
      flip(spots, side).map(([x, y]): Spot => {
        const rootY = 0.34 * side
        return [mix(0.5, x, grown), mix(rootY, y, grown)]
      })
    for (const prong of PRONGS) {
      brush(context, shrink(prong), 0.17 * grown, 0.03, ink(0.5, 0.4))
      brush(context, shrink(prong), 0.1 * grown, 0.012, ink(0.98, 0.1))
    }
    brush(context, shrink(ANTLER), 0.24 * grown, 0.045, ink(0.5, 0.4))
    brush(context, shrink(ANTLER), 0.16 * grown, 0.018, ink(0.98, 0.1))
  }
}

/** Flames of hair that grow out from the jaw. */
function paintBeard(context: Context, grown: number) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const share = i / 16
      const wild = Math.sin(i * 12.9 + 1) * 0.5 + 0.5
      const x = mix(1.42, -0.25, share)
      const y = mix(0.46, 0.8, Math.sin(share * 2.4))
      const far = mix(0.5, 1.6, share) * (0.55 + 0.95 * wild) * grown
      brush(
        context,
        flip(
          [
            [x + 0.12, y - 0.12],
            [x - far * 0.16, y + far * (0.2 + 0.3 * wild)],
            [x - far * 0.6, y + far * (0.34 + 0.42 * wild)],
            [x - far * 1.05, y + far * (0.3 + 0.9 * wild)],
          ],
          side
        ),
        mix(0.09, 0.14, share),
        0.004,
        ink(mix(0.3, 0.92, wild), i % 3 === 0 ? 0.2 : mix(0.5, 1, 1 - wild))
      )
    }
  }
}

function paintEars(context: Context, grown: number) {
  for (const side of [-1, 1]) {
    const ear = flip(
      [
        [0.35, 0.92],
        [-0.15, 1.42],
        [-0.95 * grown, 1.72],
        [-0.55 * grown, 1.24],
        [0, 0.88],
      ],
      side
    )
    smoothPath(context, ear)
    context.fillStyle = ink(0.62, 0.55, grown)
    context.fill()
    brush(
      context,
      flip(
        [
          [0.2, 1],
          [-0.2, 1.3],
          [-0.7 * grown, 1.55],
        ],
        side
      ),
      0.09,
      0.01,
      ink(0.28, 0.85, 0.75 * grown)
    )
  }
}

function paintFace(context: Context, dragon: number, coat: Coat) {
  const half = morph(KOI_FACE, DRAGON_FACE, dragon)
  const outline = [...half, ...flip(half, -1).reverse()]
  const light = mix(coat.light, 0.62, dragon)
  const warm = mix(coat.warm, 0.42, dragon)
  const tip = mix(1.24, 2.2, dragon)

  smoothPath(context, outline)
  const wash = context.createLinearGradient(-0.7, 0, tip, 0)
  wash.addColorStop(0, ink(light, warm, 0))
  wash.addColorStop(0.3, ink(light, warm))
  wash.addColorStop(1, ink(mix(light, 0.8, dragon), warm))
  context.fillStyle = wash
  context.fill()

  context.save()
  context.clip()
  for (const side of [-1, 1]) {
    const shade = context.createLinearGradient(0, side * 0.35, 0, side * 1.1)
    shade.addColorStop(0, ink(0.2, 0.4, 0))
    shade.addColorStop(1, ink(0.16, 0.45, 0.62))
    context.fillStyle = shade
    context.fillRect(-1, Math.min(0, side * 1.4), 5, 1.4)
  }
  if (coat.patches > 0.05 && dragon < 0.9) {
    smoothPath(context, [
      [0.62, 0.05],
      [0.3, 0.5],
      [-0.3, 0.62],
      [-0.9, 0.3],
      [-0.9, -0.42],
      [-0.2, -0.6],
      [0.4, -0.38],
    ])
    context.fillStyle = ink(0.66, 1, 0.85 * coat.patches * (1 - dragon))
    context.fill()
  }
  context.save()
  context.translate(mix(0.55, 1.25, dragon), 0)
  context.scale(mix(0.95, 1.35, dragon), 0.36)
  const ridge = context.createRadialGradient(0, 0, 0, 0, 0, 1)
  ridge.addColorStop(0, ink(1, 0.15, mix(0.3, 0.6, dragon)))
  ridge.addColorStop(1, ink(1, 0.15, 0))
  context.fillStyle = ridge
  context.fillRect(-1, -1, 2, 2)
  context.restore()
  context.restore()

  for (const side of [-1, 1]) {
    const gill = morph(
      [
        [0.42, 0.78],
        [0.12, 0.66],
        [-0.02, 0.4],
        [0.02, 0.2],
      ],
      [
        [0.98, 0.86],
        [0.42, 0.98],
        [-0.02, 0.8],
        [-0.2, 0.5],
      ],
      dragon
    )
    brush(
      context,
      flip(gill, side),
      0.012,
      0.035,
      ink(0.12, 0.4, 0.55 * (1 - rise(0.2, 0.7, dragon)))
    )
    if (dragon < 0.35) continue
    const grown = rise(0.35, 0.85, dragon)
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 3 - row; i++) {
        context.beginPath()
        context.arc(
          0.55 - i * 0.26 - row * 0.1,
          side * (0.82 - row * 0.2),
          0.15,
          Math.PI * 0.6,
          Math.PI * 1.4
        )
        context.strokeStyle = ink(0.18, 0.5, 0.45 * grown)
        context.lineWidth = 0.028
        context.stroke()
      }
    }
  }
}

function paintEyes(context: Context, dragon: number) {
  const x = mix(0.66, 1.06, dragon)
  const y = mix(0.58, 0.47, dragon)
  const size = mix(0.1, 0.19, dragon)
  for (const side of [-1, 1]) {
    context.save()
    context.translate(x, y * side)
    context.rotate(side * mix(0.5, 0.32, dragon))
    context.beginPath()
    context.ellipse(0, 0, size * 1.55, size * 1.15, 0, 0, Math.PI * 2)
    context.fillStyle = ink(0.1, 0.3, 0.85)
    context.fill()
    context.beginPath()
    context.ellipse(0, 0, size * 1.15, size * 0.8, 0, 0, Math.PI * 2)
    context.fillStyle = ink(mix(0.5, 1, dragon), 0.35, 1, dragon)
    context.fill()
    context.beginPath()
    context.ellipse(
      size * 0.1,
      0,
      mix(size * 0.62, size * 0.3, dragon),
      size * 0.66,
      0,
      0,
      Math.PI * 2
    )
    context.fillStyle = ink(0.02, 0.1)
    context.fill()
    context.beginPath()
    context.arc(size * 0.35, -side * size * 0.3, size * 0.2, 0, Math.PI * 2)
    context.fillStyle = ink(1, 0)
    context.fill()
    context.restore()

    const brow = rise(0.25, 0.85, dragon)
    if (brow < 0.02) continue
    for (let i = 0; i < 7; i++) {
      const lift = i / 6
      const wild = Math.sin(i * 7.7) * 0.5 + 0.5
      brush(
        context,
        flip(
          [
            [1.36 - lift * 0.3, 0.2 + lift * 0.14],
            [0.98 - lift * 0.2, 0.26 + lift * 0.1],
            [0.42 - lift * 0.35, 0.36 + lift * 0.42],
            [
              mix(0.4, -0.55 - lift * 0.75 - wild * 0.3, brow),
              mix(0.4, 0.42 + lift * 1.15, brow),
            ],
          ],
          side
        ),
        mix(0.12, 0.085, lift) * brow,
        0.006,
        ink(mix(0.98, 0.7, lift), mix(0.08, 0.75, lift), brow)
      )
    }
  }
}

function paintMuzzle(context: Context, dragon: number) {
  const grown = rise(0.15, 0.85, dragon)
  const reach = -0.92 * (1 - dragon)
  context.save()
  context.translate(reach, 0)
  for (const side of [-1, 1]) {
    const x = mix(1.1 + 0.92, 1.9, dragon)
    const y = mix(0.12, 0.26, dragon) * side
    if (grown > 0.02) paintSnarl(context, side, grown)
    context.beginPath()
    context.ellipse(
      x + 0.03,
      y,
      mix(0.03, 0.1, dragon),
      mix(0.022, 0.055, dragon),
      side * -0.7,
      0,
      Math.PI * 2
    )
    context.fillStyle = ink(0.03, 0.3, 0.92)
    context.fill()
  }
  if (grown > 0.02) {
    for (let i = 0; i < 4; i++) {
      const x = 1.62 - i * 0.19
      const wide = 0.3 - i * 0.02
      context.beginPath()
      context.ellipse(x, 0, 0.07, wide, 0, -Math.PI / 2, Math.PI / 2)
      context.strokeStyle = ink(0.16, 0.5, 0.42 * grown)
      context.lineWidth = 0.03
      context.stroke()
    }
  }
  context.restore()
}

function paintSnarl(context: Context, side: number, grown: number) {
  const draw = (
    spots: readonly Spot[],
    from: number,
    to: number,
    colour: string
  ) => brush(context, flip(spots, side), from * grown, to, colour)

  for (let i = 0; i < 5; i++) {
    const fang = 1.96 - i * 0.21
    const edge = i === 0 ? 0.5 : 0.52 - i * 0.015
    draw(
      [
        [fang, edge - 0.08],
        [fang - 0.03, edge + 0.07],
        [fang - 0.12, edge + (i === 0 ? 0.24 : 0.15)],
      ],
      0.055,
      0.004,
      ink(1, 0, grown)
    )
  }
  draw(
    [
      [2.12, 0.16],
      [2.0, 0.47],
      [1.62, 0.47],
      [1.22, 0.58],
      [0.72, 0.86],
    ],
    0.045,
    0.006,
    ink(0.12, 0.7, 0.85 * grown)
  )
  context.beginPath()
  context.ellipse(1.9, 0.26 * side, 0.24, 0.19, side * -0.5, 0, Math.PI * 2)
  context.fillStyle = ink(0.88, 0.32, 0.85 * grown)
  context.fill()
  draw(
    [
      [1.98, 0.42],
      [1.74, 0.44],
      [1.62, 0.28],
      [1.72, 0.14],
    ],
    0.02,
    0.035 * grown,
    ink(0.14, 0.5, 0.7 * grown)
  )
}

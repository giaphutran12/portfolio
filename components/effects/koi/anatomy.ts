import { KIND, type Mesh, type Paint } from './mesh'
import { chance, clamp, mix, rise, sample } from './numbers'
import type { Spine } from './spine'

/** Half widths from nose to tail, as a share of the widest spot. */
const KOI_SHAPE = [0.5, 0.9, 1, 0.99, 0.9, 0.72, 0.5, 0.33, 0.23]
const DRAGON_SHAPE = [
  0.62, 0.66, 0.74, 0.88, 0.98, 1, 0.98, 0.92, 0.82, 0.66, 0.46, 0.26, 0.08,
]

export interface Coat {
  light: number
  warm: number
  /** How much of the back carries warm patches, 0 to 1. */
  patches: number
  seed: number
}

export interface Pose {
  spine: Spine
  /** 0 is a koi, 1 is a dragon. */
  dragon: number
  /** Half the widest width in pixels. */
  girth: number
  /** Seconds, for everything that flutters by itself. */
  time: number
  /** Phase of the swimming wave. */
  beat: number
  coat: Coat
}

/** A spot measured along the back and sideways from it, in girths. */
type Spot = readonly [along: number, aside: number]

export function halfWidth(pose: Pose, share: number): number {
  return (
    pose.girth *
    mix(sample(KOI_SHAPE, share), sample(DRAGON_SHAPE, share), pose.dragon)
  )
}

export class Painter {
  private mesh: Mesh

  constructor(mesh: Mesh) {
    this.mesh = mesh
  }

  paint(pose: Pose) {
    const { dragon } = pose
    const koi = 1 - dragon
    if (koi > 0.02) this.fins(pose, koi)
    if (dragon > 0.3) this.legs(pose, rise(0.3, 0.85, dragon))
    this.tail(pose)
    this.body(pose)
    this.crest(pose)
    if (dragon > 0.12) this.mane(pose, rise(0.12, 0.8, dragon))
    this.head(pose)
    this.whiskers(pose)
  }

  private paintFor(pose: Pose, own: Partial<Paint>): Paint {
    return {
      kind: KIND.stroke,
      light: pose.coat.light,
      warm: pose.coat.warm,
      alpha: 1,
      seed: pose.coat.seed,
      length: 1,
      width: 1,
      dragon: pose.dragon,
      ...own,
    }
  }

  private body(pose: Pose) {
    const { spine, coat, girth } = pose
    const start = girth * mix(1.3, 1.5, pose.dragon)
    const rows = 72
    const paint = this.paintFor(pose, {
      kind: KIND.body,
      alpha: coat.patches,
      length: spine.length,
      width: girth,
    })
    this.mesh.begin()
    for (let row = 0; row <= rows; row++) {
      const along = mix(spine.length, start, row / rows)
      const share = along / spine.length
      const half = halfWidth(pose, share)
      const left = spine.place(along, -half)
      const right = spine.place(along, half)
      this.mesh.corner(left.x, left.y, share, -1, paint)
      this.mesh.corner(right.x, right.y, share, 1, paint)
    }
  }

  /** One brush stroke through spots given in girths from `root`. */
  private stroke(
    pose: Pose,
    root: number,
    spots: readonly Spot[],
    width: number,
    own: Partial<Paint>,
    taper = 1,
    smooth = 6
  ) {
    const { spine, girth } = pose
    const steps = (spots.length - 1) * smooth
    const alongs = spots.map(([along]) => along)
    const asides = spots.map(([, aside]) => aside)
    const centre: { x: number; y: number }[] = []
    let length = 0
    for (let step = 0; step <= steps; step++) {
      const share = step / steps
      const spot = spine.place(
        root + curve(alongs, share) * girth,
        curve(asides, share) * girth
      )
      const last = centre.at(-1)
      if (last) length += Math.hypot(spot.x - last.x, spot.y - last.y)
      centre.push(spot)
    }
    const paint = this.paintFor(pose, { length, width: width * girth, ...own })
    this.mesh.begin()
    for (const [step, spot] of centre.entries()) {
      const before = centre[Math.max(0, step - 1)] ?? spot
      const after = centre[Math.min(steps, step + 1)] ?? spot
      const dx = after.x - before.x
      const dy = after.y - before.y
      const size = Math.hypot(dx, dy) || 1
      const share = step / steps
      const swell = mix(1, Math.sin(Math.PI * (0.18 + 0.82 * share)), taper)
      const point = Math.min(1, Math.sqrt(share * 7) + 0.12)
      const half = width * girth * Math.max(0.04, swell) * point
      const nx = (-dy / size) * half
      const ny = (dx / size) * half
      this.mesh.corner(spot.x + nx, spot.y + ny, share, -1, paint)
      this.mesh.corner(spot.x - nx, spot.y - ny, share, 1, paint)
    }
  }

  /** A soft fin: rays that fan out from a short root. */
  private fan(
    pose: Pose,
    shape: {
      from: number
      to: number
      aside: number
      side: number
      angles: readonly [number, number]
      reach: readonly number[]
      flutter: number
      late: number
    },
    own: Partial<Paint>
  ) {
    const { spine, girth, time, beat } = pose
    const { from, to, aside, side, angles, reach, flutter, late } = shape
    const rays = 14
    const rings = 7
    const paint = this.paintFor(pose, { kind: KIND.fin, ...own })
    const spotOn = (ray: number, ring: number) => {
      const spread = ray / rays
      const out = ring / rings
      const wave =
        Math.sin(beat * late - out * 2.6 - spread * 1.4 + side) *
          flutter *
          out ** 1.4 +
        Math.sin(time * 1.7 + spread * 5 + side * 2) * 0.05 * out
      const angle = mix(angles[0], angles[1], spread) + wave
      const far = sample(reach, spread) * out * girth
      const curl = out ** 2 * 0.22 * far
      return spine.place(
        mix(from, to, spread) + Math.cos(angle) * far + curl,
        side * (aside * girth + Math.sin(angle) * far)
      )
    }
    for (let ring = 0; ring < rings; ring++) {
      this.mesh.begin()
      for (let ray = 0; ray <= rays; ray++) {
        const near = spotOn(ray, ring)
        const far = spotOn(ray, ring + 1)
        const across = (ray / rays) * 2 - 1
        this.mesh.corner(near.x, near.y, ring / rings, across, paint)
        this.mesh.corner(far.x, far.y, (ring + 1) / rings, across, paint)
      }
    }
  }

  private fins(pose: Pose, koi: number) {
    const { spine, coat } = pose
    const size = mix(0.55, 1, koi)
    const own = {
      light: mix(coat.light, 1, 0.35),
      warm: coat.warm * 0.7,
      alpha: 0.9 * rise(0.05, 0.45, koi),
    }
    for (const side of [-1, 1]) {
      this.fan(
        pose,
        {
          from: spine.length * 0.2,
          to: spine.length * 0.27,
          aside: 0.72,
          side,
          angles: [1.32, 0.4],
          reach: [1.7 * size, 2.5 * size, 2.55 * size, 1.9 * size, 1 * size],
          flutter: 0.2,
          late: 0.5,
        },
        { ...own, seed: coat.seed + side }
      )
      this.fan(
        pose,
        {
          from: spine.length * 0.5,
          to: spine.length * 0.55,
          aside: 0.55,
          side,
          angles: [1, 0.34],
          reach: [0.9 * size, 1.45 * size, 1.4 * size, 0.8 * size],
          flutter: 0.16,
          late: 0.5,
        },
        { ...own, alpha: own.alpha * 0.85, seed: coat.seed + side * 3 }
      )
    }
  }

  private tail(pose: Pose) {
    const { spine, coat, dragon, time } = pose
    const koi = 1 - rise(0.25, 0.8, dragon)
    const end = spine.length * 0.985
    if (koi > 0.02) {
      for (const side of [-1, 1]) {
        this.fan(
          pose,
          {
            from: end - pose.girth * 0.1,
            to: end,
            aside: 0.02,
            side,
            angles: [0.62, -0.1],
            reach: [2.7, 3.7, 3.5, 2.6, 1.7].map((far) => far * koi),
            flutter: 0.34,
            late: 1,
          },
          {
            light: mix(coat.light, 1, 0.35),
            warm: coat.warm * 0.7,
            alpha: koi,
            seed: coat.seed + side * 7,
          }
        )
      }
    }
    const flames = rise(0.25, 0.9, dragon)
    if (flames < 0.02) return
    for (let i = 0; i < 13; i++) {
      const lean = (i / 12) * 2 - 1
      const wave = Math.sin(time * 1.5 + i * 0.9) * 0.35
      const far = (6.4 - Math.abs(lean) * 2.8 + chance(i + 4) * 1.4) * flames
      this.stroke(
        pose,
        end - pose.girth * (0.2 + Math.abs(lean) * 1.6),
        [
          [0, lean * 0.1],
          [far * 0.34, (lean * 1.15 + wave * 0.3) * flames],
          [far * 0.7, (lean * 1.5 + wave) * flames],
          [far, (lean * 0.7 + wave * 1.7) * flames],
        ],
        0.24,
        {
          light: 0.62 + 0.25 * chance(i),
          warm: 0.35 + 0.5 * chance(i + 9),
          alpha: 0.95 * Math.sqrt(flames),
          seed: i,
        }
      )
    }
  }

  /** The back fin of the koi, which becomes the dragon's row of spines. */
  private crest(pose: Pose) {
    const { spine, dragon, girth, time, beat } = pose
    const koi = 1 - dragon
    if (koi > 0.05) {
      this.stroke(
        pose,
        spine.length * 0.3,
        [
          [0, 0],
          [0.9, 0.1 * Math.sin(beat)],
          [1.9, 0.18 * Math.sin(beat - 0.7)],
          [2.9, 0.3 * Math.sin(beat - 1.4)],
        ],
        0.15,
        { light: 0.3, warm: 0.3, alpha: 0.6 * koi, seed: 3 }
      )
    }
    const grown = rise(0.18, 0.75, dragon)
    if (grown < 0.02) return
    const gap = girth * 0.98
    const count = Math.floor((spine.length * 0.86) / gap)
    for (let i = 0; i < count; i++) {
      const along = girth * 2.6 + i * gap
      const share = along / spine.length
      const size = halfWidth(pose, share) / girth
      const sway = Math.sin(time * 1.1 - i * 0.42) * 0.16
      const far = (1.9 + 0.7 * chance(i * 3.3)) * size * grown
      const lean = -turnOf(pose, along) * size
      this.stroke(
        pose,
        along,
        [
          [0, lean],
          [far * 0.45, lean + 0.06 + sway * 0.6],
          [far, lean + 0.3 + sway * 1.6],
        ],
        0.23 * size,
        {
          light: mix(0.72, 0.95, chance(i * 1.9)),
          warm: mix(0.2, 0.8, chance(i * 4.7)),
          alpha: 0.88 * grown,
          seed: i,
        }
      )
    }
  }

  private mane(pose: Pose, grown: number) {
    const { time } = pose
    const strands = 40
    for (let i = 0; i < strands; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const order = Math.floor(i / 2) / (strands / 2 - 1)
      const wild = chance(i * 1.7 + 2)
      const sway = Math.sin(time * 1.25 + i * 1.3) * 0.22
      const out = mix(1.05, 0.2, order)
      const far = mix(3.1, 5.4, 1 - Math.abs(order - 0.45) * 1.5) + wild * 1.3
      this.stroke(
        pose,
        pose.girth * mix(1.25, 2.9, order),
        [
          [0, side * out * 0.8],
          [far * 0.28 * grown, side * (out + (0.75 + wild * 0.35) * grown)],
          [
            far * 0.64 * grown,
            side * (out + (0.72 + wild * 0.5) * grown) + sway * grown,
          ],
          [
            far * grown,
            side * (out + (0.15 + wild * 0.95) * grown) + sway * 2.2 * grown,
          ],
        ],
        mix(0.2, 0.13, wild),
        {
          light: mix(0.4, 0.98, chance(i * 2.9)),
          warm: mix(0.25, 0.95, chance(i * 5.1)),
          alpha: 0.95 * Math.sqrt(grown),
          seed: i * 2.3,
        }
      )
    }
  }

  private legs(pose: Pose, grown: number) {
    const { spine, girth, beat, time } = pose
    for (const [share, swing, size] of [
      [0.215, 0, 1],
      [0.6, 2.1, 0.92],
    ] as const) {
      const root = spine.length * share
      const body = halfWidth(pose, share) / girth
      for (const side of [-1, 1]) {
        const pull = Math.sin(beat * 0.55 + swing + (side > 0 ? 1.5 : 0)) * 0.42
        const at = (along: number, aside: number): Spot => [
          along * grown * size,
          side * (body * 0.55 + aside * grown * size),
        ]
        const elbow = at(1.5 + pull * 0.4, 1.35)
        const wrist = at(0.35 + pull * 1.4, 2.35)
        const skin = { light: 0.6, warm: 0.42, alpha: 0.96 * grown }
        for (let i = 0; i < 4; i++) {
          const drift = Math.sin(time * 1.4 + i + side) * 0.16
          this.stroke(
            pose,
            root,
            [
              elbow,
              [elbow[0] + 0.6 + i * 0.16, elbow[1] + side * (0.62 - i * 0.3)],
              [
                elbow[0] + 1.35 + i * 0.4,
                elbow[1] + side * (0.86 - i * 0.52) + drift,
              ],
            ],
            0.13,
            {
              light: 0.8,
              warm: 0.75,
              alpha: 0.8 * grown,
              seed: i + side,
            }
          )
        }
        this.stroke(
          pose,
          root,
          [at(-0.5, -0.35), at(0.6, 0.65), elbow],
          0.5 * size * grown,
          { ...skin, seed: 21, dragon: 2 },
          0.35
        )
        this.stroke(
          pose,
          root,
          [elbow, at(1.1 + pull * 0.8, 1.85), wrist],
          0.33 * size * grown,
          { ...skin, seed: 22, dragon: 2 },
          0.25
        )
        for (let toe = 0; toe < 5; toe++) {
          const spread = toe === 4 ? 2.5 : -1.15 + toe * 0.55
          const reach = toe === 4 ? 0.62 : 0.86 + 0.14 * Math.sin(toe * 1.7)
          const dx = -Math.cos(spread) * reach
          const dy = Math.sin(spread) * reach * side + side * 0.16
          const knuckle: Spot = [
            wrist[0] + dx * 0.78 * grown,
            wrist[1] + (dy * 0.78 + side * 0.08) * grown,
          ]
          const tip: Spot = [
            wrist[0] + dx * 1.45 * grown,
            wrist[1] + dy * 1.25 * grown,
          ]
          this.stroke(
            pose,
            root,
            [wrist, knuckle],
            0.16 * size,
            {
              ...skin,
              light: 0.6,
              seed: toe,
            },
            0.9
          )
          this.stroke(
            pose,
            root,
            [
              [mix(wrist[0], knuckle[0], 0.7), mix(wrist[1], knuckle[1], 0.7)],
              [
                (knuckle[0] + tip[0]) / 2 - 0.06,
                (knuckle[1] + tip[1]) / 2 + side * 0.08,
              ],
              tip,
            ],
            0.085 * size,
            { light: 1, warm: 0.02, alpha: grown, seed: toe }
          )
        }
      }
    }
  }

  private head(pose: Pose) {
    const { spine, girth, dragon } = pose
    const size = girth * HEAD_REACH * mix(1, 1.42, dragon)
    const paint = this.paintFor(pose, { kind: KIND.head })
    const neck = spine.place(girth * mix(1.35, 2.15, dragon), 0)
    const nose = spine.place(girth * 0.2, 0)
    const away = Math.hypot(neck.x - nose.x, neck.y - nose.y) || 1
    const fx = (nose.x - neck.x) / away
    const fy = (nose.y - neck.y) / away
    this.mesh.begin()
    for (const [along, aside] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      this.mesh.corner(
        neck.x + (fx * along - fy * aside) * size,
        neck.y + (fy * along + fx * aside) * size,
        along,
        aside,
        paint
      )
    }
  }

  private whiskers(pose: Pose) {
    const { dragon, time } = pose
    const grown = rise(0.02, 0.8, dragon)
    const nose = mix(0.16, -0.95, dragon)
    for (const side of [-1, 1]) {
      const curl = Math.sin(time * 0.9 + side) * 0.45
      const far = mix(0.42, 1, grown)
      const spots: Spot[] = [
        [nose, side * mix(0.24, 0.5, dragon)],
        [nose - 0.95 * grown, side * mix(0.46, 1.9, grown)],
        [nose + 1.1 * far - 0.1, side * (0.6 + 2.7 * grown) + curl * 0.4],
        [nose + 0.45 + 3.6 * grown, side * (0.72 + 2.3 * grown) + curl],
        [nose + 0.7 + 6.6 * grown, side * (0.78 + 3.3 * grown) + curl * 2],
      ]
      this.stroke(
        pose,
        0,
        spots,
        mix(0.035, 0.085, grown),
        {
          light: mix(0.8, 1, grown),
          warm: 0.2,
          alpha: 0.9,
          seed: side,
        },
        1,
        12
      )
    }
  }
}

/** How far the dragon rolls its back to one side. The shader does the same. */
function turnOf({ dragon, girth, coat }: Pose, along: number): number {
  return 0.44 * dragon * Math.sin(along / (girth * 8) + coat.seed)
}

/** Half the side of the head picture, in girths. */
export const HEAD_REACH = 4

/** A smooth line through evenly spaced values. */
function curve(values: readonly number[], share: number): number {
  const last = values.length - 1
  const place = clamp(share) * last
  const index = Math.min(last - 1, Math.floor(place))
  const t = place - index
  const p1 = values[index] ?? 0
  const p2 = values[index + 1] ?? p1
  const p0 = values[index - 1] ?? 2 * p1 - p2
  const p3 = values[index + 2] ?? 2 * p2 - p1
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  )
}

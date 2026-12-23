import { lerp, type Vec } from './clay'

/** What a part is made of. The shader paints each its own way. */
export const PART = {
  skin: 0,
  horn: 1,
  eye: 2,
  tooth: 3,
  tongue: 4,
  throat: 5,
} as const

export interface Part {
  points: Vec[]
  normals: Vec[]
  triangles: [number, number, number][]
  kind: number
  onJaw: boolean
  /** Parts stretched between skull and jaw say so for each corner. */
  jaws?: boolean[]
}

export function hingeAt(dragon: number): readonly [number, number] {
  return [lerp(0.3, 0.42, dragon), lerp(-0.1, -0.2, dragon)]
}

const rise = (from: number, to: number, at: number) => {
  const share = Math.max(0, Math.min(1, (at - from) / (to - from)))
  return share * share * (3 - 2 * share)
}

const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (a: Vec): Vec => {
  const size = Math.hypot(...a) || 1
  return [a[0] / size, a[1] / size, a[2] / size]
}
const across = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

function smooth(spots: readonly Vec[], share: number): Vec {
  const place = share * (spots.length - 1)
  const index = Math.min(spots.length - 2, Math.floor(place))
  const t = place - index
  const p1 = spots[index] ?? [0, 0, 0]
  const p2 = spots[index + 1] ?? p1
  const p0 = spots[index - 1] ?? minus([2 * p1[0], 2 * p1[1], 2 * p1[2]], p2)
  const p3 = spots[index + 2] ?? minus([2 * p2[0], 2 * p2[1], 2 * p2[2]], p1)
  const mixed = (i: 0 | 1 | 2) =>
    0.5 *
    (2 * p1[i] +
      (p2[i] - p0[i]) * t +
      (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t * t +
      (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * t * t * t)
  return [mixed(0), mixed(1), mixed(2)]
}

/** A tapering tube: horns, teeth, claws. */
export function spike(
  spots: readonly Vec[],
  thickness: (share: number) => number,
  kind: number,
  { rings = 10, sides = 8, onJaw = false, flat = 1 } = {}
): Part {
  const points: Vec[] = []
  const normals: Vec[] = []
  const triangles: Part['triangles'] = []
  let side: Vec = [0, 0, 1]
  for (let ring = 0; ring <= rings; ring++) {
    const share = ring / rings
    const here = smooth(spots, share)
    const along = unit(
      minus(
        smooth(spots, Math.min(1, share + 0.02)),
        smooth(spots, Math.max(0, share - 0.02))
      )
    )
    const up = unit(across(along, side))
    side = unit(across(up, along))
    const half = Math.max(0.002, thickness(share))
    for (let i = 0; i < sides; i++) {
      const turn = (i / sides) * Math.PI * 2
      const u = Math.cos(turn)
      const v = Math.sin(turn) * flat
      const out: Vec = [
        side[0] * u + up[0] * v,
        side[1] * u + up[1] * v,
        side[2] * u + up[2] * v,
      ]
      points.push([
        here[0] + out[0] * half,
        here[1] + out[1] * half,
        here[2] + out[2] * half,
      ])
      normals.push(unit(out))
      if (ring < rings) {
        const a = ring * sides + i
        const b = ring * sides + ((i + 1) % sides)
        triangles.push([a, b, a + sides], [b, b + sides, a + sides])
      }
    }
  }
  return { points, normals, triangles, kind, onJaw }
}

function eyeball(at: Vec, [rx, ry, rz]: Vec, tilt: number): Part {
  const points: Vec[] = []
  const normals: Vec[] = []
  const triangles: Part['triangles'] = []
  const rings = 8
  const sides = 12
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  for (let ring = 0; ring <= rings; ring++) {
    const tilt = (ring / rings) * Math.PI
    for (let i = 0; i < sides; i++) {
      const turn = (i / sides) * Math.PI * 2
      const out: Vec = [
        Math.sin(tilt) * Math.cos(turn),
        Math.sin(tilt) * Math.sin(turn),
        Math.cos(tilt),
      ]
      const ex = out[0] * rx
      const ey = out[1] * ry
      points.push([
        at[0] + ex * cos - ey * sin,
        at[1] + ex * sin + ey * cos,
        at[2] + out[2] * rz,
      ])
      normals.push(out)
      if (ring < rings) {
        const a = ring * sides + i
        const b = ring * sides + ((i + 1) % sides)
        triangles.push([a, a + sides, b], [b, a + sides, b + sides])
      }
    }
  }
  return { points, normals, triangles, kind: PART.eye, onJaw: false }
}

/** The dark of the mouth, stretched between palate and jaw. */
function throat(m: (koi: number, full: number) => number, bite: number): Part {
  const points: Vec[] = []
  const normals: Vec[] = []
  const triangles: Part['triangles'] = []
  const jaws: boolean[] = []
  const steps = 7
  for (let i = 0; i <= steps; i++) {
    const share = i / steps
    const x = m(0.5, 0.46 + share * 0.98)
    for (const side of [1, -1]) {
      const z = side * m(0.02, 0.16 - share * 0.05) * bite
      points.push(
        [x, m(-0.12, -0.2 + share * 0.1), z],
        [x - 0.1 * share, m(-0.13, -0.27 + share * 0.02), z]
      )
      normals.push([0, 0, side], [0, 0, side])
      jaws.push(false, true)
      if (i < steps) {
        const a = i * 4 + (side > 0 ? 0 : 2)
        triangles.push([a, a + 1, a + 4], [a + 1, a + 5, a + 4])
      }
    }
  }
  return { points, normals, triangles, kind: PART.throat, onJaw: false, jaws }
}

const mirrored = (part: Part): Part => ({
  ...part,
  points: part.points.map(([x, y, z]) => [x, y, -z]),
  normals: part.normals.map(([x, y, z]) => [x, y, -z]),
  triangles: part.triangles.map(([a, b, c]) => [a, c, b]),
})

/** Horns, eyes, teeth and tongue, grown to the same stage as the clay. */
export function partsAt(dragon: number): Part[] {
  const m = (koi: number, full: number) => lerp(koi, full, dragon)
  const horn = rise(0.2, 1, dragon)
  const bite = rise(0.3, 1, dragon)
  const root: Vec = [m(0.1, 0.06), m(0.16, 0.5), m(0.2, 0.2)]
  const grow = (spot: Vec, by: number): Vec => [
    lerp(root[0], spot[0], by),
    lerp(root[1], spot[1], by),
    lerp(root[2], spot[2], by),
  ]
  const antler = ([0, 1, 2, 3, 4] as const).map((i) =>
    grow(
      (
        [
          [0.14, 0.42, 0.18],
          [0.0, 1.0, 0.3],
          [-0.42, 1.5, 0.44],
          [-1.0, 1.78, 0.52],
          [-1.55, 2.3, 0.46],
        ] as const
      )[i],
      horn
    )
  )
  const tine = (spots: readonly Vec[]) => spots.map((spot) => grow(spot, horn))
  const one = (part: Part) => [part, mirrored(part)]
  const ring = (share: number) => 1 + 0.07 * Math.cos(share * 46)

  return [
    ...one(
      spike(
        antler,
        (s) => 0.145 * horn * (1 - s * 0.94) ** 0.62 * ring(s),
        PART.horn,
        {
          rings: 26,
          sides: 9,
        }
      )
    ),
    ...one(
      spike(
        tine([
          [-0.08, 1.16, 0.34],
          [0.0, 1.6, 0.44],
          [-0.16, 2.06, 0.46],
        ]),
        (s) => 0.088 * horn * (1 - s) ** 0.6,
        PART.horn,
        { rings: 9 }
      )
    ),
    ...one(
      spike(
        tine([
          [-0.62, 1.62, 0.47],
          [-1.1, 1.5, 0.58],
          [-1.62, 1.62, 0.64],
        ]),
        (s) => 0.08 * horn * (1 - s) ** 0.6,
        PART.horn,
        { rings: 9 }
      )
    ),
    ...one(
      eyeball(
        [m(0.6, 0.79), m(0.07, 0.195), m(0.37, 0.262)],
        [m(0.075, 0.115), m(0.075, 0.058), m(0.075, 0.06)],
        m(0, -0.42)
      )
    ),
    ...TEETH.flatMap(([x, y, z, size, lean, onJaw]) =>
      one(
        spike(
          [
            [x * m(0.5, 1), y, z * m(0.7, 1)],
            [
              x * m(0.5, 1) + lean * 0.4 * size,
              y + (onJaw ? 0.55 : -0.55) * size * bite,
              z * m(0.7, 1) + 0.02,
            ],
            [
              x * m(0.5, 1) - lean * 0.5 * size,
              y + (onJaw ? 1 : -1) * size * bite,
              z * m(0.7, 1),
            ],
          ],
          (s) => 0.21 * size * bite * (1 - s) ** 0.7,
          PART.tooth,
          { rings: 5, sides: 6, onJaw }
        )
      )
    ),
    throat(m, bite),
    spike(
      [
        [0.7, -0.3, 0],
        [1.05, -0.22, 0],
        [1.36, -0.2, 0],
        [1.62, -0.1, 0],
      ].map(([x = 0, y = 0, z = 0]): Vec => [m(0.6, x), m(-0.12, y), z]),
      (s) => 0.13 * bite * (1 - s) ** 0.5,
      PART.tongue,
      { rings: 12, sides: 7, onJaw: true, flat: 0.4 }
    ),
  ]
}

const TEETH: readonly (readonly [
  x: number,
  y: number,
  z: number,
  size: number,
  lean: number,
  onJaw: boolean,
])[] = [
  [1.68, -0.09, 0.18, 0.46, 0.32, false],
  [1.87, -0.02, 0.08, 0.15, 0.2, false],
  [1.46, -0.05, 0.2, 0.17, 0.2, false],
  [1.26, -0.08, 0.22, 0.21, 0.24, false],
  [1.08, -0.13, 0.23, 0.17, 0.2, false],
  [0.92, -0.16, 0.24, 0.13, 0.2, false],
  [1.5, -0.2, 0.13, 0.42, 0.3, true],
  [1.3, -0.24, 0.16, 0.19, 0.24, true],
  [1.12, -0.25, 0.19, 0.16, 0.2, true],
  [0.95, -0.26, 0.21, 0.13, 0.2, true],
]

import type { Ink } from './ink'
import type { Mesh, Pose } from './mesh'
import { ease, type Growth, mix, type Ring, segments } from './spine'

// Coordinates in the head study are in pen units, the seam of the
// operculum at (0,0), +x swimming aft. The bottom lip has its own hinge.
function cheek(b: Ink) {
  const { rand, c } = b
  return b.tile(394, 375, -296, -220, () => {
    const contour =
      'M-229 -165 C-113 -183 30 -127 63 -42 C118 63 -36 180 -120 107 Q-191 58 -237 -82Z'
    b.path(contour, b.gradient(8, -155, -59, 135, 237, 58, 40, 137, 239), 15, 6)
    c.save()
    c.clip(new Path2D(contour))
    for (let i = 0; i < 1150; i++) {
      const x = rand() * 330 - 244
      const y = rand() * 290 - 160
      b.oval(
        x,
        y,
        rand() * 2,
        1 + rand() * 13,
        rand() > 0.57 ? 205 : 39,
        -0.7 + (x + 210) / 260
      )
    }
    c.restore()
    b.brush(
      [-160, 41, -65, 193, 96, 22, 35, -66],
      [4, 46, 15, 0],
      0.79,
      0.22,
      104
    )
    b.brush(
      [-132, 77, -64, 144, 64, 69, 49, -31],
      [10, 32, 30, 0],
      0.93,
      0.17,
      98
    )
    b.brush([-141, 79, -51, 181, 52, 78, 67, -3], [8, 16, 10, 0], 1, 0.19, 89)
    b.brush(
      [-219, -54, -171, 93, -127, 126, -49, 125],
      [16, 39, 8, 0],
      0.83,
      0.1
    )
    const plate =
      'M-230 -165 Q-183 -192 -92 -140 Q47 -60 5 16 Q-22 83 -91 65 Q-173 53 -230 -63Z'
    b.path(plate, b.gradient(-57, -125, -142, 13, 146, 34, 76, 194, 239), 32, 5)
    c.save()
    c.clip(new Path2D(plate))
    for (let i = 0; i < 1000; i++) {
      const x = rand() * 250 - 230
      const y = rand() * 210 - 140
      b.oval(
        x,
        y,
        0.3 + rand() * 1.2,
        4 + rand() * 18,
        rand() > 0.44 ? 62 : 225,
        0.5 + x / 137
      )
    }
    c.restore()
    b.brush(
      [-200, -141, -160, -90, -183, 41, -36, 65],
      [9, 48, 25, 0],
      0.8,
      0.09,
      136
    )
    b.brush(
      [-200, -111, -157, 58, -31, 133, 11, -17],
      [7, 9, 18, 0],
      0.97,
      0.36,
      112
    )
    b.brush(
      [-228, -176, -137, -180, -13, -119, 55, -57],
      [12, 20, 15, 0],
      0.87,
      0.32,
      85
    )
    b.brush(
      [-239, -147, -212, -160, -182, -118, -145, -66],
      [16, 19, 13, 0],
      0.97,
      0.15
    )
    b.brush(
      [-231, -130, -217, -50, -185, -1, -133, 28],
      [31, 7, 10, 0],
      0.78,
      0.18,
      75
    )
    c.save()
    c.translate(-15, 1)
    // Shadow socket and sclera. Keep the pin light off centre.
    b.oval(-81, -52, 50, 41, 16, 0.45)
    b.brush(
      [-131, -81, -121, -16, -78, -6, -47, -23],
      [2, 8, 10, 0],
      0.89,
      0.12
    )
    b.oval(-84, -47, 30, 31, b.gradient(-78, -90, -90, -28, 30, 55, 251))
    b.oval(-86, -51, 23, 24, 19)
    b.oval(-87, -50, 16, 17, b.gradient(-83, -78, -84, -42, 0, 9, 109))
    b.oval(-94, -49, 7, 6, 255, 0.18)
    b.oval(-89, -40, 1.5, 1.5, 255)
    b.brush(
      [-143, -103, -92, -99, -66, -60, 9, -51],
      [13, 48, 12, 0],
      0.55,
      0.22
    )
    b.brush(
      [-133, -102, -68, -104, -47, -49, 24, -39],
      [12, 22, 17, 0],
      1,
      0.16,
      97
    )
    b.brush(
      [-91, -98, -35, -106, -36, -65, 18, -46],
      [5, 14, 18, 0],
      0.84,
      0.15
    )
    c.restore()
    for (let i = 0; i < 2; i++) {
      const x = -177 + 37 * i
      const y = -128 + 15 * i
      b.oval(x, y, 13, 10, 232, 0.3)
      b.oval(x, y - 3, 10, 9, 24, 0.4)
      b.oval(x - 4, y - 5, 2, 2, 210)
    }
    b.path('M-205 -144 Q-271 -207 -272 -106 L-238 -67 L-208 -58Z', 16)
    b.brush(
      [-267, -131, -251, -231, -195, -142, -218, -66],
      [1, 20, 27, 12],
      1,
      0.07,
      96
    )
    b.oval(-218, -65, 17, 19, 41)
    b.oval(-219, -69, 13, 11, 212)
  })
}
function fan(b: Ink) {
  const { rand } = b
  return b.tile(468, 304, -54, -264, () => {
    // Stagger the ends of the paired light and dark rays to tear the edge.
    for (let i = 0; i < 43; i++) {
      const u = i / 42
      const x = 201 + 180 * u + rand() * 19 + 9 * Math.sin(46 * u)
      const y = 6 - 139 * u - 27 * Math.sin(u * 3.14) + Math.cos(u * 43) * 5
      const mid = -27 - 332 * u ** 1.35
      b.brush(
        [-25, 15 - 28 * u, 130, 24 - u * 86, x * 0.58, mid, x, y],
        [4, 13, 9, 1],
        0.62 + 0.58 * rand(),
        0.38,
        18
      )
      b.brush(
        [
          x * (0.24 + rand() * 0.45),
          mix(mid, y, 0.67),
          x * 0.76,
          mix(mid, y, 0.59),
          x - 11,
          y - 17 * u,
          x + rand() * 8,
          y,
        ],
        [0, 5, 10, 0],
        1.02,
        0.2,
        10
      )
    }
    b.brush(
      [-23, -13, 158, -82, 166, -368, 397, -122],
      [4, 13, 7, 0],
      1.05,
      0.65,
      75
    )
  })
}
export function carp(b: Ink) {
  const head = cheek(b)
  const lip = b.tile(145, 170, -116, -123, () => {
    b.path(
      'M0 1 Q-64 -31 -111 -104 Q-66 -89 16 -7',
      b.gradient(0, 2, -98, -78, 25, 180, 206),
      36,
      4
    )
    b.brush([-110, -88, -87, -79, -66, -13, 12, 9], [10, 15, 12, 0], 0.95, 0.28)
  })
  const sail = fan(b)
  const filament = b.tile(24, 65, 0, 0, () => {
    b.c.fillStyle = b.gradient(0, 0, 24, 0, 17, 228, 255, 151, 39)
    b.c.fillRect(0, 0, 24, 65)
  })
  const iris = b.tile(62, 58, -31, -29, () => {
    b.oval(0, 0, 30, 28, 21)
    b.oval(1, 2, 25, 23, b.gradient(0, -15, 0, 25, 33, 91, 233))
    b.oval(0, -2, 18, 18, 19)
    b.oval(-6, -9, 5, 5, 246)
  })
  return { head, lip, sail, filament, iris }
}
export type Carp = ReturnType<typeof carp>
export function bone(r: Ring, scale: number, offset = 0): Pose {
  return {
    x: r.x + r.r * offset * r.nx,
    y: r.y + r.r * offset * r.ny,
    angle: Math.atan2(-r.nx, r.ny),
    scale,
  }
}

export function fins(
  m: Mesh,
  a: Carp,
  rings: Ring[],
  g: Growth,
  beat: number,
  trail: number,
  near: boolean
) {
  const fish = 1 - ease(0.06, 0.72, g.length)
  if (!fish) return
  const spread = beat
  if (near) {
    const arm = bone(rings[43]!, 0.38 * fish, 0.46)
    m.stamp(a.sail, arm, -54, 264, 468, -304, 1.74 + 0.22 * spread)
    const pelvic = bone(rings[169]!, 0.26 * fish, 0.71)
    m.stamp(a.sail, pelvic, -54, -264, 468, 304, 1.14 + 0.16 * spread, 0.85)
    return
  }
  const tail = bone(
    rings[segments]!,
    0.44 * (1 - ease(0.08, 0.38, g.length)) * (1 - ease(0.2, 0.38, g.length))
  )
  const offset = 0.13 * spread + 0.29 * trail
  m.stamp(a.sail, tail, -54, -264, 468, 304, offset, 0.96)
  m.stamp(a.sail, tail, -54, 264, 468, -304, offset + 0.06, 0.88)
  for (let i = 3; i >= 0; i--) {
    const dorsal = bone(rings[57 + i * 35]!, (0.32 - 0.044 * i) * fish, -0.88)
    m.stamp(
      a.sail,
      dorsal,
      -54,
      -264,
      468,
      304,
      -0.18 + 0.14 * spread + 0.13 * i,
      0.89
    )
  }
}

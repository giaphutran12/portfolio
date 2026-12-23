import type { Ink } from './ink'
import type { Chain } from './limbs'
import { limbs } from './limbs'
import type { Mesh, Tile } from './mesh'
import { ease, type Growth, liftOff, mix, type Ring, segments } from './spine'

const columns = 10
const rows = 10
export const pitch = 56

// The feathering radiates from each scale's socket, not the centre of
// the screen. Paint tail to head so each row roofs the next.
export function scales(p: Ink) {
  return p.tile((columns + 2) * pitch, (rows + 2) * pitch, 0, 0, () => {
    const { c, rand } = p
    c.fillStyle = '#111'
    c.fillRect(0, 0, p.page.width, p.page.height)
    for (let j = rows + 2; j >= -2; j--) {
      for (let i = -1; i < columns + 3; i++) {
        c.save()
        c.translate((i + (j % 2) * 0.5) * pitch, j * pitch)
        c.scale(1.02, 1.07)
        const shape =
          'M-31 -20 Q-34 23 -18 39 Q-5 55 9 51 Q32 43 31 -6 L14 -45 L-9 -46 Z'
        p.path(shape, p.gradient(-11, 0, 14, 51, 26, 73, 142, 210, 255), 9, 5)
        c.clip(new Path2D(shape))
        const shine = 0.88 + 0.12 * rand()
        for (let ray = 0; ray < 93; ray++) {
          const a = -1.05 + rand() * 2.1
          const r = 34 + rand() * 37
          const x = Math.sin(a) * r
          const y = Math.cos(a) * r
          p.oval(
            x,
            y,
            rand() * 0.82 + 0.2,
            rand() * 24 + 2,
            (rand() > 0.59 ? 242 : 16) * shine,
            -a
          )
        }
        p.path('M-30 -4 Q-31 40 -2 51 Q19 56 31 16', null, 250, 3.7)
        for (let k = 0; k < 13; k++)
          p.oval(
            rand() * 52 - 26,
            rand() * 52,
            rand() * 2,
            rand() * 2,
            rand() > 0.33 ? 33 : 220
          )
        c.restore()
      }
    }
    // Exact wrap, including the incisions on the overlapping lip.
    const dx = c.getTransform().e
    const dy = c.getTransform().f
    c.drawImage(
      p.page,
      dx,
      dy + rows * pitch,
      (columns + 2) * pitch,
      pitch * 2,
      0,
      0,
      (columns + 2) * pitch,
      pitch * 2
    )
  })
}

// One material patch wraps the cylinder. Tip edges rise over the next
// row, with stray ink and the dark point at each three-scale junction.
export function armour(b: Ink) {
  const { rand, c } = b
  const shell = b.tile(672, 672, 0, 0, () => {
    c.fillStyle = '#464646'
    c.fillRect(0, 0, 672, 672)
    for (let j = 12; j >= -1; j--) {
      for (let i = -1; i <= 12; i++) {
        c.save()
        c.translate((i + (j % 2) * 0.5) * pitch, j * pitch)
        c.scale(1.03, 1.16)
        const s =
          'M-30 -9 Q-30 28 -15 38 L-9 39 Q-2 50 17 35 Q31 26 31 4 L30 -36 L-30 -37Z'
        b.path(s, b.gradient(20, -4, -9, 39, 183, 225, 245, 251), 68, 2.9)
        c.clip(new Path2D(s))
        b.path(
          'M-31 -3 Q-20 -6 -12 15 L-18 11 Q-16 29 11 40 Q-24 54 -31 19',
          209
        )
        b.path('M-29 17 Q-18 34 -4 40 L-11 39 L5 46 Q-28 44 -29 17', 88)
        b.path('M23 21 Q30 13 28 -4 L22 6 L24 -5 L16 4 Q27 10 23 21', 193)
        for (let k = 0; k < 12; k++)
          b.oval(
            rand() * 50 - 25,
            rand() * 35,
            rand() * 1.8,
            rand() * 6,
            rand() < 0.24 ? 167 : 245,
            -0.73
          )
        c.restore()
      }
    }
  })
  const bands = b.tile(288, 624, 0, 0, () => {
    c.fillStyle = '#333'
    c.fillRect(0, 0, 288, 624)
    for (let i = 8; i >= -2; i--) {
      c.save()
      c.translate(144, i * 78)
      const d = 'M-143 -57L144 -54L144 2Q128 51 -1 57 Q-110 53 -145 1Z'
      b.path(d, b.gradient(-148, 0, 142, -3, 130, 208, 244, 223, 148), 58, 6)
      c.clip(new Path2D(d))
      b.path('M-134 -20 Q-83 48 104 20 Q-38 65 -131 12Z', 214)
      for (let j = 0; j < 111; j++) {
        const x = rand() * 283 - 141
        b.oval(
          x,
          rand() * 79 - 38,
          rand() * 1.7,
          rand() * 36,
          rand() > 0.3 ? 234 : 160,
          -0.04
        )
      }
      for (let j = 0; j < 30; j++)
        b.oval(
          rand() * 219 - 110,
          rand() * 65 - 20,
          rand() * 46,
          rand(),
          216,
          0.03
        )
      b.path('M-142 5 Q-94 51 -5 49 L-10 52 L32 53 Q-24 66 -70 48L-81 49Z', 140)
      c.restore()
    }
  })
  const spike = b.tile(176, 96, -16, -78, () => {
    b.path(
      'M-3 4 Q35 -25 66 -28 Q108 -67 159 -62 Q124 -50 104 -27 Q122 -36 137 -34 Q90 -22 74 6',
      b.gradient(21, 4, 5, -54, 81, 173, 252, 242),
      47,
      2
    )
    b.path(
      'M-7 7 Q33 -15 64 -24 L40 -10 Q83 -54 149 -63 Q110 -51 88 -30 L94 -30 Q67 -15 64 -2',
      254
    )
    b.path('M36 -7 Q89 -49 126 -52 Q98 -46 91 -33 L86 -34 Q79 -22 36 -7', 194)
    b.path(
      'M12 -7 Q55 -14 85 -51 L74 -27 Q53 -20 50 -10 Q76 -9 126 -25 L104 -5 L145 -17 L105 7 L13 5Z',
      212
    )
    b.brush([46, -5, 70, -28, 112, -35, 135, -52], [4, 5, 2, 0], 1.05, 0.51, 11)
    b.brush([5, 3, 63, -12, 70, -64, 167, -64], [2, 4, 4, 0], 1.1, 0.32, 15)
  })
  return { shell, bands, spike }
}

function fin(
  m: Mesh,
  spike: Tile,
  r: Ring,
  g: Growth,
  wind: number,
  i: number,
  side: number
) {
  const s = r.station
  const inside = s > 4 && s < 11.7
  const air = liftOff(g.flight)
  const fade =
    1 -
    ease(2.65, 3.98, s) +
    ease(4.45, 5.6, s) -
    ease(10.96, 11.74, s) +
    ease(11.77, 12.36, s)
  // Fold the comb flat under the hips as the folded feet push out and
  // again when they bank to the dorsal side during flight.
  const hips = ease(21, 24, s) * (1 - ease(29, 31, s))
  const tuck = Math.max(
    ease(0.001, 0.053, g.flight),
    1 - ease(0.22, 0.64, g.legs[3]!)
  )
  const size =
    g.fin *
    (1 - hips * tuck) *
    mix(
      side === (inside ? 1 : -1) ? fade : 0,
      ease(0.07, 0.57, -side * r.bank),
      air
    ) *
    (0.76 + 0.27 * Math.sin(i * 9.15) + 0.17 * Math.cos(i * 20.1))
  if (size < 0.04) return
  const span = r.r * (1.24 + 0.16 * Math.sin(i * 5)) * (1 + 0.15 * wind)
  const h = r.r * 0.72 * size
  m.stamp(
    spike,
    {
      x: r.x + r.nx * r.r * side * 0.965,
      y: r.y + r.ny * r.r * side * 0.965,
      angle: Math.atan2(-r.nx, r.ny),
      scale: 1,
    },
    -0.08 * span,
    h * 0.82 * side,
    span,
    -side * h,
    0,
    r.light * 1.09
  )
}

// A rolling cross section: 0 = left edge, .5 = face on, 1 = right edge.
// The ventral plates turn toward the eye, then under the foreground loop.
function ventral(s: number) {
  return (
    0.88 -
    0.31 * ease(2, 4, s) -
    0.49 * ease(4.4, 7.6, s) -
    0.34 * ease(9.6, 11.8, s) +
    1.32 * ease(12.4, 14, s) -
    0.19 * ease(21, 27, s) +
    0.26 * ease(27, 33, s)
  )
}
// Project the near semicircle. A negative U addresses the repeating scale
// bed. V is a material coordinate, independent of the current path length.
// Suppress the light on the lower coil behind the leading head and on
// receding scales under a banking foot. Never darken the face itself.
function cover(r: Ring, head: Ring, u: number, g: Growth) {
  if (!g.flight) return 1
  const x = (r.x - head.x) / head.r
  const y = (r.y - head.y) / head.r
  const dx = x + 1.14
  const dy = y - 1.1
  const shade =
    ease(0.075, 0.14, u) * (1 - ease(5, 25, dx * dx + dy * dy)) * 0.95

  return 1 - shade * ease(0, 0.017, g.flight)
}
export function sweep(
  mesh: Mesh,
  rings: Ring[],
  g: Growth,
  small: boolean,
  spike: Tile,
  wind: number,
  legs: Chain[]
) {
  const steps = small ? 12 : 22
  let previous = 0
  for (let i = segments; i >= 0; i -= i > 450 ? 1 : 2) {
    const r = rings[i]!
    const u = i / segments
    const step = i < 432 ? 2 : 1
    if (i % step === 0 && r.station < 36) {
      fin(mesh, spike, r, g, wind, i, -1)
      fin(mesh, spike, r, g, wind, i, 1)
    }
    const start = mesh.used
    const z = 20 * u + 12 * u ** 3
    const center = ventral(r.station)
    const shade = cover(r, rings[0]!, u, g)
    // The shoulder bulges from the cylinder itself. Keep the same scale
    // UVs through the bulge; only displace the surface and turn its light.
    const limb = legs.find(
      (l) => l.upper > 0 && Math.abs(limbs[l.index]!.socket - r.station) < 1.65
    )
    for (let j = 0; j <= steps; j++) {
      const v = j / steps
      const angle = Math.PI * (v - 0.5)
      const offset =
        Math.sin(angle) *
        r.r *
        mix(0.25, 1, ease(0, 0.049, u) + (1 - ease(0, 0.049, u)) * g.length)
      const rim = Math.abs(2 * v - 1) ** 8
      const carp = 0.36 + 0.86 * Math.cos(angle + 0.31) + 1.06 * rim
      const relief =
        0.39 +
        0.68 * Math.cos(angle) +
        0.26 * Math.sin(angle) * -r.ny +
        0.18 * rim
      let light = mix(carp, relief + 0.079, g.length) * r.light * shade
      let x = r.x + r.nx * offset
      let y = r.y + r.ny * offset
      if (limb) {
        const dx = (x - limb.shoulder.x) / limb.size
        const dy = (y - limb.shoulder.y) / limb.size
        const bulge = limb.upper * (1 - ease(0, 128 * 128, dx * dx + dy * dy))
        const falloff = bulge * (1 - rim)
        x += falloff * (limb.elbow.x - limb.shoulder.x) * 0.28
        y += falloff * (limb.elbow.y - limb.shoulder.y) * 0.28
        // Keep the original scale field over the graft. Turn it into
        // shadow only on the underside, without a white halo above.
        light *= 1 - 0.38 * bulge * ease(-8, 70, dy)
      }
      if (g.flight) {
        const surface = r.depth + r.r * Math.cos(angle)
        for (const leg of legs) {
          const gap = leg.wrist.z - surface
          if (gap <= 0) continue
          const dx = x - leg.wrist.x - gap * 0.09
          const dy = y - leg.wrist.y - gap * 0.22
          const penumbra = leg.size * 137 + gap * 0.56
          const d = dx * dx + dy * dy
          if (d < penumbra * penumbra)
            light *=
              1 -
              ease(0, 0.009, g.flight) *
                0.82 *
                (1 - ease(0.12, 1, d / (penumbra * penumbra)))
        }
      }
      const n = mesh.used
      mesh.point(
        x,
        y,
        -1 - columns * v,
        z + (0.3 - 0.26 * g.length) * Math.sin(3 * v + u * 8),
        light,
        center,
        r.bank
      )
      if (j && i !== segments)
        mesh.quad(previous + j - 1, previous + j, n - 1, n)
    }
    previous = start
  }
}

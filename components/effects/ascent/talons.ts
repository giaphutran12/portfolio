import type { Ink } from './ink'
import { legInk, skin } from './leg-skin'
import type { Chain } from './limbs'
import type { Mesh } from './mesh'
import type { Point } from './spine'

function pebbles(b: Ink, x: number, y: number, r: number) {
  const c = b.c
  c.save()
  c.translate(x, y)
  c.scale(r, r)
  b.path(
    'M-.7 -1 Q.56 -1.2 1.1 -.18 Q1 .67 -.14 .96 L-1 .75',
    b.gradient(-0.9, -0.6, 0.7, 0.8, 192, 251, 252),
    91,
    0.075
  )
  b.path('M.2 .72 Q.89 .53 1 -.3 L.86 .53 Z', 106)
  c.restore()
}
export function engraving(b: Ink) {
  const hide = legInk(b)
  const joint = b.tile(123, 126, -61, -63, () => {
    b.path(
      'M-51 21 Q-63 2 -36 -23 L-37 -17 Q-11 -52 28 -34 L22 -30 L54 -17 L35 10 L43 10 Q30 36 -2 34 L10 47 Q-37 30 -37 10 L-51 26',
      b.gradient(-17, -31, 8, 38, 245, 229, 181, 107)
    )
    b.brush([-46, -4, -23, -45, 3, -40, 38, -15], [2, 12, 9, 0], 1, 0.4, 19)
    b.brush([-48, 0, -48, 39, -8, 43, 13, 53], [3, 15, 10, 0], 0.54, 0.29, 22)
    b.path(
      'M-26 -23 Q-11 4 23 6 Q-21 -1 -26 -23 M-38 1Q-25 26 14 27 Q-29 33 -38 1',
      58
    )
    for (let i = 0; i < 15; i++)
      b.oval(
        -30 + b.rand() * 60,
        b.rand() * 31 - 18,
        1 + b.rand(),
        2 + b.rand() * 7,
        b.rand() > 0.45 ? 244 : 114,
        -0.73
      )
  })
  const digit = b.tile(128, 55, -19, -28, () => {
    b.path(
      'M-10 -18 Q18 -14 22 -15 Q32 -27 40 -11 Q65 -6 77 -17 Q97 -26 104 2 Q89 27 74 16 Q45 9 29 15 Q-4 25 -10 6',
      b.gradient(0, -18, 0, 20, 250, 235, 202, 75),
      48,
      3
    )
    b.path(
      'M-15 -10 Q18 -26 22 -8 Q39 -22 42 -6 L63 -11 L80 -16 L74 -3 L21 6 L-15 11',
      241
    )
    for (let i = 1; i <= 6; i++) {
      const x = i * 13
      b.path(`M${x} 11 q-6 -8 -2 -15 q-1 8 7 15Z`, 73)
      b.oval(x - 4, -9, 4, 2, 253, -0.5)
    }
  })
  const hook = b.tile(94, 102, -31, -37, () => {
    b.path(
      'M-28 14 Q-17 10 -23 -14 Q-7 -35 10 -19 Q26 -12 16 12 Q2 34 -28 14',
      b.gradient(-10, -21, -16, 19, 246, 211, 86),
      39,
      2.4
    )
    b.brush([-27, -4, -19, -19, -5, -35, 13, -9], [1, 9, 6, 0], 1.08, 0.43, 17)
    b.path('M-11 14 Q-8 -4 12 -12 L-2 6 Q17 4 10 12Z', 49)
    b.path(
      'M-2 8 Q-6 -9 9 -10 C43 -9 58 33 36 54 Q51 17 2 9Z',
      b.gradient(32, 7, 16, 30, 250, 241, 177, 98),
      32,
      2.5
    )
    b.path('M-17 12 Q-10 -13 6 -16 Q-10 -14 -17 -3 L-14 -12 L-24 -3Z', 91)
    b.path('M10 -10 Q43 -7 45 32 Q42 4 11 -1Z', 254)
    b.path('M4 8 Q36 9 42 35 Q33 19 4 8', 137)
    b.path('M-19 -8 Q-9 -21 3 -19 L-5 -13 Q-9 -13 -13 3 Z', 238)
    b.path('M-15 -12 Q4 -29 10 -16 Q-2 -18 -7 -8', 255)
  })
  const tendon = b.tile(180, 112, -53, -56, () => {
    b.path(
      'M-45 28 Q-63 -9 -22 -31 L-31 -25 Q6 -52 52 -21 Q104 -19 121 2 Q70 -5 13 24 L25 18 Q-14 41 -45 28',
      b.gradient(0, -33, 0, 38, 248, 227, 179, 115)
    )
    b.brush(
      [-52, -2, -30, -59, 26, -17, 96, -11],
      [0, 13, 11, 0],
      1.11,
      0.27,
      24
    )
    b.brush([-35, 19, -30, 32, 28, 13, 83, 3], [3, 6, 4, 0], 0.49, 0.42, 18)
    for (let i = 4; i >= 0; i--) {
      const x = i * 19 - 24
      pebbles(b, x, -14 + i * 2, 14)
      pebbles(b, x + 3, -1 + i * 2, 14)
    }
  })
  const palm = b.tile(180, 130, -80, -67, () => {
    b.path(
      'M-47 -29 Q-18 -9 5 -20 Q19 -22 37 -10 Q75 -23 79 -8 Q81 7 60 10 Q39 11 43 23 Q54 44 34 45 Q11 34 -2 46 Q-23 53 -26 37 Q-32 28 -43 36 C-60 49 -74 29 -55 17 Q-17 3 -47 -29',
      b.gradient(0, -26, 8, 53, 179, 244, 210, 99)
    )
    b.path(
      'M-43 -28 Q-24 -9 -14 -7 Q10 -7 19 -16 L42 -6 L66 -12 L56 2 Q12 -2 40 36 Q7 3 -4 30 Q1 10 -44 25 Q-7 6 -43 -28',
      244
    )
    b.path(
      'M-49 34 Q-29 19 -17 28 Q-27 26 -49 38 M-12 39 Q-7 27 -2 28 L8 41 Q1 36 -12 44 M14 19 Q27 22 37 42 L31 42Z M41 5 Q57 4 69 7 L49 12Z',
      91
    )
    b.path(
      'M-57 18 Q-40 7 -30 13 L-27 9 Q-19 12 -12 17 L-25 15 Q-42 17 -54 27 Q-51 20 -57 18 M-42 13 Q-35 20 -31 28 Q-42 24 -42 13 M56 -12 Q63 -10 67 -5 Q64 -13 56 -12',
      140
    )
    // The web continues the wrist tendons; the four roots disappear
    // below one pad. Keep the tips and the last joint free to curl.
    b.path(
      'M-49 -41 Q-19 -4 2 -17 L-5 -12 Q27 -24 63 -11 Q24 -14 13 1 Q18 8 25 18 Q2 4 -11 13 L-26 17 Q-19 -4 -49 -41',
      217
    )
    b.path(
      'M-28 -39 Q-4 -9 29 -12 Q6 -8 4 5 L-6 12 L-12 8 Q-20 -19 -28 -39',
      245
    )
    b.path(
      'M-17 -8 Q-7 8 -43 24 Q-18 17 -8 5 M-2 9 Q-13 24 -21 40 L-19 29 L-26 32 Z M12 2 Q24 12 42 33 Q18 20 12 2 M7 -7 Q51 -18 78 -7 L53 -8 L65 -5 Z',
      137
    )
    for (let i = 0; i < 7; i++) {
      const x = -37 + i * 7
      const y = -37 + i * 8
      b.path(`M${x - 7} ${y + 3} q8 -10 21 -1 q-10 -13 -21 -3Z`, 85)
      b.path(`M${x + 7} ${y + 3} q7 -8 18 -4 q-8 -7 -18 1Z`, 157)
    }
    for (let i = 0; i < 34; i++) {
      const x = 46 * Math.cos(i * 2.1)
      const y = 21 + 6 * Math.sin(i * 2.7)
      b.oval(x, y, 0.6, 3 + Math.sin(i) * 2, i % 2 ? 218 : 117, -x * 0.022)
    }
  })
  return { hide, joint, digit, hook, tendon, palm }
}
type Anatomy = ReturnType<typeof engraving>
export function drawLeg(m: Mesh, a: Anatomy, leg: Chain, alpha = 1) {
  const first = m.used
  limb(m, a, leg)
  if (alpha < 1) m.attenuate(first, alpha)
}
function limb(m: Mesh, a: Anatomy, leg: Chain) {
  const { elbow, wrist, fingers, upper, spread, claw, size, light } = leg
  if (!upper) return
  skin(m, a.hide, leg)
  function digit(start: Point, end: Point, height: number) {
    const tile = a.digit
    const angle = Math.atan2(end.y - start.y, end.x - start.x)
    const d = Math.hypot(end.x - start.x, end.y - start.y)
    const factor = d / 86
    const anchor = -19
    const h = height
    m.stamp(
      tile,
      { ...start, angle, scale: 1 },
      anchor * factor,
      -h / 2,
      tile.w * factor,
      h,
      0,
      light
    )
  }
  function joint(p: Point, r: number) {
    m.stamp(a.joint, { ...p, scale: r, angle: 0 }, -61, -63, 123, 126, 0, light)
  }
  if (!spread) return
  for (const f of fingers) {
    digit(wrist, f.knuckle, 59 * size * spread)
    digit(f.knuckle, f.toe, 54 * size * spread)
    if (leg.index !== 0) joint(f.knuckle, size * 0.29 * spread)
    if (claw)
      m.stamp(
        a.hook,
        { ...f.toe, angle: f.nail, scale: size * claw },
        -31,
        -37 * f.hook,
        94,
        102 * f.hook,
        0,
        light
      )
  }
  if (leg.index === 0) {
    m.stamp(
      a.palm,
      { ...wrist, scale: size * spread, angle: leg.swing + leg.bend },
      -80,
      -67,
      180,
      130,
      0,
      light
    )
    return
  }
  m.stamp(
    a.tendon,
    {
      ...wrist,
      angle:
        Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x) +
        Math.PI -
        (leg.index === 3 ? 0.96 : 0),
      scale: size * spread,
    },
    -28,
    -29,
    95,
    58,
    0,
    light
  )
}

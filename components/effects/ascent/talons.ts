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
  return { hide, joint, digit, hook, tendon }
}
type Anatomy = ReturnType<typeof engraving>
export function drawLeg(m: Mesh, a: Anatomy, leg: Chain) {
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
    joint(f.knuckle, size * 0.29 * spread)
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

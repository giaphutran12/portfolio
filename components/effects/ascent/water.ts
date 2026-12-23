import type { Ink } from './ink'
import { type Mesh, solid } from './mesh'
import {
  ease,
  type Growth,
  mix,
  type Point,
  type Ring,
  segments,
} from './spine'

const { cos, sin, PI } = Math
const fract = (n: number) => n - Math.floor(n)
const hash = (n: number) => fract(Math.sin(n * 71.615 + 9.12) * 28167)
function froth(b: Ink, x: number, y: number, r: number) {
  b.oval(x, y, r * 1.12, r * 1.24, 239)
  if (r > 2 && b.rand() > 0.3) {
    b.oval(x + r * 0.12, y + r * 0.28, r * 0.8, r * 0.9, 74 + 110 * b.rand())
    b.oval(x - r * 0.22, y - r * 0.36, r * 0.43, r * 0.33, 255)
  }
}
export function riverInk(b: Ink) {
  const { rand, c } = b
  const streak = b.tile(260, 780, 0, 0, () => {
    // The falling sheet has transparent selvedges. Wrap each stroke in Y.
    for (let i = 0; i < 2150; i++) {
      const u = (rand() + rand()) * 0.5
      const x = u * 260
      const y = rand() * 740 + 20
      const w = 0.25 + rand() ** 4 * 3.5
      const h = rand() ** 3 * 122 + 3
      const value = rand() > 0.18 ? 164 + rand() * 114 : 15
      c.globalAlpha = 0.3 + 0.69 * rand()
      const angle = (rand() - 0.5) * 0.06
      for (let j = -1; j <= 1; j++) {
        if (y + 740 * j + h < 0 || y + 740 * j - h > 780) continue
        b.oval(x, y + 740 * j, w, h, value, angle)
      }
    }
    c.globalAlpha = 1
    for (let i = 0; i < 2600; i++) {
      const x = rand() * 260
      const y = rand() * 740 + 20
      const r = rand() ** 4 * 2 + 0.3
      b.oval(x, y, r, rand() ** 3 * 9 + r, rand() < 0.4 ? 29 : 242)
    }
  })
  // Small translucent eddies only. The silhouette of the spray is
  // formed by the individual ballistic drops, never a repeated crest.
  const mist = b.tile(304, 224, -152, -112, () => {
    for (let j = 0; j < 85; j++) {
      const x = (rand() - 0.5) * 183
      const y = (rand() - 0.5) * 102
      const r = 16 + rand() * 38
      const fog = c.createRadialGradient(x, y, 0, x, y, r)
      fog.addColorStop(0, '#fff9e828')
      fog.addColorStop(1, '#fff9e800')
      b.oval(x, y, r, r, fog)
    }
    for (let i = 0; i < 1750; i++) {
      c.globalAlpha = rand() * 0.65
      const r = 0.3 + rand() ** 5 * 1.6
      b.oval(
        (rand() + rand() - 1) * 148,
        (rand() + rand() - 1) * 105,
        r,
        r * 1.2,
        248
      )
    }
  })
  const drop = b.tile(24, 30, -12, -15, () => froth(b, 0, 0, 8))
  const glow = b.tile(144, 144, -72, -72, () => {
    const g = c.createRadialGradient(0, 0, 1, 0, 0, 71)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.18, '#ffffff73')
    g.addColorStop(0.5, '#ffffff20')
    g.addColorStop(1, '#ffffff00')
    b.oval(0, 0, 72, 72, g)
  })
  return { streak, mist, glow, drop }
}
type Water = ReturnType<typeof riverInk>
function spritz(
  m: Mesh,
  a: Water,
  x: number,
  y: number,
  velocity: number,
  radius: number,
  alpha: number
) {
  m.stamp(
    a.drop,
    { x, y, scale: radius, angle: velocity },
    -1.3,
    -2,
    2.6,
    4,
    0,
    1.2,
    alpha
  )
}
function haze(
  m: Mesh,
  a: Water,
  x: number,
  y: number,
  width: number,
  height: number,
  alpha: number
) {
  m.stamp(
    a.mist,
    { x, y, angle: 0, scale: 1 },
    -width * 0.5,
    -height * 0.5,
    width,
    height,
    0,
    1.11,
    alpha
  )
}
// Vertical strips carrying the same material, each with its own free-fall
// speed. Each strip bends from a horizontal lip into a vertical sheet.
export function falls(
  m: Mesh,
  a: Water,
  p: number,
  time: number,
  w: number,
  h: number,
  margin: number,
  small: boolean
) {
  const opacity = 1 - ease(0.205, 0.489, p)
  if (!opacity) return
  const count = small ? 12 : 22
  const height =
    h * (ease(0.044, 0.198, p) * 0.56 - 0.26 + ease(0.207, 0.476, p) * 0.72) -
    margin * (1 - ease(0.02, 0.181, p))
  const length = h * 1.66 + margin * 2.1
  for (let i = 0; i <= count; i++) {
    const u = i / count
    const x = w * (-0.1 + 0.91 * u) + 31 * hash(i)
    const crest = height + h * (0.087 * sin(u * 8 - 1) + 0.12 * u)
    const width = (w * (1.08 + 1.03 * hash(i + 9))) / count
    const speed = (time * 0.84 + p * 6) * (0.82 + 0.23 * hash(i - 1))
    const light =
      opacity * (0.55 + 0.63 * hash(i + 23)) * (1 - 0.58 * ease(0.63, 1, u))
    const strip = small ? 18 : 30
    // Split at the material wrap, not the edge of the screen. This
    // keeps mip derivatives local without a second draw for the river.
    const start = fract(hash(i) - speed)
    function pair(v: number, row: number, connect: boolean) {
      const y = crest + length * v
      const l =
        x + 83 * Math.sqrt(v) + 115 * v + 6 * sin(v * 13 + u * 11 + time)
      const r = l + width * (0.78 + 0.55 * v + 0.15 * sin(v * 14 + i))
      const alpha = Math.min(
        1,
        light *
          (0.55 + 0.38 * cos(v * 13 - speed * 6 + i) + 0.44 * Math.exp(-v * 18))
      )
      const n = m.used
      const ty = a.streak.y + 20 + row * 740
      m.point(l, y, a.streak.x, ty, 1.13, alpha)
      m.point(r, y + 9, a.streak.x + a.streak.w, ty, 1.13, alpha)
      if (connect) m.quad(n - 2, n - 1, n, n + 1)
    }
    let repeat = 1
    for (let j = 0; j <= strip; j++) {
      const v = j / strip
      const row = start + v * 2.6
      if (row >= repeat) {
        pair((repeat - start) / 2.6, 1, true)
        pair((repeat - start) / 2.6, 0, false)
        repeat++
      }
      pair(v, fract(row), j !== 0)
    }
    const density = opacity * (0.56 + 0.47 * hash(i + 32))
    const wave = Math.sin(14 * u + time * 1.4)
    haze(
      m,
      a,
      x + 0.5 * width,
      crest + 12 + wave * 9,
      width * 2.24,
      79 + 29 * wave,
      density * 0.51
    )
    const jets = small ? 21 : 34
    for (let k = 0; k < jets; k++) {
      const seed = i * 39 + k
      const t = fract(hash(seed) + (time + p * 3) * (0.91 + hash(seed + 9)))
      const force = hash(seed + 21)
      const px =
        x + width * (0.12 + 0.65 * hash(seed - 4)) + t * (91 * force - 38)
      const py = crest + 6 - 202 * t * force + 204 * t * t
      spritz(
        m,
        a,
        px,
        py,
        force - 0.6,
        0.67 + hash(seed - 5) ** 3 * 1.96,
        density * sin(t * PI)
      )
    }
  }
}
function segment(
  m: Mesh,
  a: Point,
  b: Point,
  width: number,
  light: number,
  alpha: number
) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  m.stamp(
    solid,
    { ...a, angle: Math.atan2(dy, dx), scale: 1 },
    -width * 0.5,
    -width * 0.5,
    len + width,
    width,
    0,
    light,
    alpha
  )
}
function arc(
  m: Mesh,
  a: Point,
  b: Point,
  jitter: number,
  key: number,
  width: number,
  alpha: number
) {
  let last = a
  const n = width > 1 ? 86 : 17
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const x =
      mix(a.x, b.x, t) +
      jitter *
        sin(t * PI) *
        (sin(t * 18 + key) + 0.67 * sin(t * 47) + (hash(i + key) - 0.5) * 1.6)
    const y =
      mix(a.y, b.y, t) + jitter * 0.55 * (hash(key - i) - 0.5) * sin(t * PI)
    const next = { x, y }
    if (width > 1) {
      segment(m, last, next, width * 8, 1.1, 0.033 * alpha)
      if (i % 16 === 5)
        arc(
          m,
          next,
          { x: x + hash(i) * 184 - 72, y: y - 112 },
          5,
          key + i,
          0.57,
          0.65 * alpha
        )
    }
    segment(m, last, next, width, 1.6, alpha)
    last = next
  }
}
export function storm(
  m: Mesh,
  a: Water,
  p: number,
  g: Growth,
  rings: Ring[],
  time: number,
  w: number,
  h: number,
  margin: number,
  small: boolean
) {
  const last = rings[segments]!
  if (g.strike) {
    const flash = g.strike * (0.83 + 0.14 * cos(p * 390))
    arc(
      m,
      last,
      { x: w * 0.94, y: -h * 0.6 - margin },
      6,
      1 + Math.floor(64 * p),
      1.36,
      flash
    )
    m.stamp(
      a.glow,
      { ...last, angle: 0, scale: 1 },
      -140,
      -140,
      280,
      280,
      0,
      1.3,
      flash
    )
    for (let i = 0; i < 20; i++) {
      const angle = hash(i + 6) * PI * 2
      const length = 18 + hash(i) * 73
      segment(
        m,
        last,
        { x: last.x + cos(angle) * length, y: last.y + sin(angle) * length },
        0.8,
        1.2,
        flash
      )
    }
  }
  const foam = 1 - ease(0.18, 0.408, p)
  if (foam) {
    for (let i = 0; i < 19; i++) {
      const u = i / 18
      const k = fract(time * 0.46 + hash(i))
      const lift = 28 + 84 * hash(i - 6)
      const x = w * u + 72 * k - 42
      const y = h + margin - k * lift
      haze(m, a, x, y, 128 + 62 * k, 74 + lift * k, 0.44 * foam * sin(k * PI))
      haze(m, a, w * u, h + margin - 6, 177, 147, foam * 0.36)
    }
    const n = small ? 305 : 840
    for (let i = 0; i < n; i++) {
      const t = fract(
        hash(i + 20) + (time + 6 * p) * (0.65 + 0.74 * hash(i + 12))
      )
      const x = hash(i) * w + 117 * t * (hash(i + 7) - 0.5)
      const force = (0.6 + 0.4 * sin(x * 0.017 + time)) * hash(i - 2)
      const y = h + margin + 3 - 4 * t * (1 - t) * (11 + 101 * force)
      spritz(
        m,
        a,
        x,
        y,
        0.64 * sin(i * 11),
        0.74 + hash(i + 8) ** 4 * 2.11,
        foam * sin(t * PI)
      )
    }
    for (let i = 0; i < 22; i++) {
      const life = fract(time * 0.76 + i * 0.61 + p * 5)
      const j = rings[Math.floor(((i + life) / 22) * segments)]!
      const side = i % 2 ? -1 : 1
      haze(
        m,
        a,
        j.x + j.r * j.nx * side,
        j.y + j.r * j.ny * side + life * 35,
        108,
        78,
        foam * 0.26 * sin(PI * life)
      )
    }
  }
  // Droplets shed in the climb and break free at the lip.
  const spray = 1 - ease(0.375, 0.673, p)
  if (!spray) return
  const n = small ? 400 : 950
  for (let i = 0; i < n; i++) {
    const u = hash(i)
    const t = fract(hash(i + 4) + (time + p * 3) * (0.38 + 0.77 * hash(i + 2)))
    const r = 0.6 + hash(i + 1) ** 8 * 1.48
    const side = i % 2 ? 1 : -1
    const speed = hash(i + 5)
    const start = rings[Math.floor(u * segments)]!
    const x = start.x + side * (start.r * 0.76 + t * (86 + speed * 174))
    const y = start.y - 235 * t * hash(i + 7) + t * t * 390
    m.stamp(
      a.drop,
      { x, y, angle: -side * (1 - t), scale: r },
      -1.4,
      -2.8,
      2.8,
      4.8,
      0,
      1.14,
      spray * sin(t * PI)
    )
  }
}

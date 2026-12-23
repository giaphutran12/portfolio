import type { Carp } from './carp'
import { local, type Mesh, type Pose, type Tile } from './mesh'
import type { Motion } from './motion'
import { ease, type Growth, mix, type Ring, unit } from './spine'
import type { engrave } from './visage'

type Mask = ReturnType<typeof engrave>
type Controls = [number, number][]
const farWhisker: Controls = [
  [64, 502],
  [22, 485],
  [-45, 488],
  [-74, 452],
  [-54, 395],
  [38, 307],
  [64, 230],
  [5, 112],
  [-24, 44],
  [20, -21],
  [113, -50],
  [241, -67],
  [353, -132],
]
const streamer: Controls = [
  [162, 493],
  [318, 401],
  [607, 316],
  [863, 340],
  [967, 326],
  [1097, 345],
  [1190, 333],
  [1253, 274],
  [1330, 114],
  [1458, -11],
  [1553, -38],
  [1662, 0],
]
const nearWhisker: Controls = [
  [162, 493],
  [214, 490],
  [321, 538],
  [435, 573],
  [554, 558],
  [650, 506],
  [739, 452],
  [819, 428],
  [904, 457],
]
function thread(
  mesh: Mesh,
  t: Tile,
  p: Pose,
  controls: Controls,
  reach: number,
  trail: number,
  beat: number,
  fish?: Pose,
  blend = 1,
  air = 0
) {
  const end = controls.length - 1
  const [x, y] = controls[0]!
  let prev = local(p, x - 0.1, y)
  for (let i = 0; i <= 72; i++) {
    const u = i / 72
    const z = end * u
    const j = Math.min(end - 1, Math.floor(z))
    const v = z - j
    const a = controls[Math.max(0, j - 1)]!
    const b = controls[j]!
    const c = controls[j + 1]!
    const d = controls[Math.min(j + 2, end)]!
    function axis(k: 0 | 1) {
      return (
        mix(b[k], c[k], v) +
        0.5 *
          v *
          (1 - v) *
          ((1 - v) * (2 * b[k] - c[k] - a[k]) +
            v * (b[k] + d[k] - 2 * c[k]) * -1)
      )
    }
    let pin = local(
      p,
      x + (axis(0) - x) * reach + trail * u * u * 35,
      y +
        (axis(1) - y) * reach +
        u * reach * (22 * Math.sin(beat - u * 6) + 48 * trail)
    )
    if (fish && blend < 1) {
      const far = controls === farWhisker
      const t = (far ? 0.61 : 1) * (0.8 + reach * 0.88)
      const f = local(
        fish,
        (far ? -260 : -220) - t * u * (164 + 41 * Math.sin(u * 8 + beat)),
        (far ? -102 : -72) + t * u * (246 + 23 * Math.sin(beat - u * 8))
      )
      pin = { x: mix(f.x, pin.x, blend), y: mix(f.y, pin.y, blend) }
    }
    if (air) {
      const far = controls === farWhisker
      const root = local(p, x, y)
      const along =
        (far ? 1020 : 846) * u * u -
        (far ? 130 : -21) * Math.sin(u * Math.PI * 2)
      const lag = trail * 65 * u + u * 63 * Math.sin(beat - u * 8)
      const fall =
        (far ? -403 : 88) * Math.sin(u * Math.PI * 1.12) +
        lag +
        u * (far ? -133 : 74)
      pin.x = mix(pin.x, root.x + along * p.scale, air)
      pin.y = mix(pin.y, root.y + fall * p.scale, air)
    }
    const dx = pin.x - prev.x
    const dy = pin.y - prev.y
    const r =
      (p.scale * (5.9 * (1 - u) ** 0.74)) / Math.max(0.001, Math.hypot(dx, dy))
    const n = mesh.used
    mesh.point(pin.x - r * dy, pin.y + r * dx, t.x, t.y + u * t.h, 1.11)
    mesh.point(pin.x + r * dy, pin.y - r * dx, t.x + t.w, t.y + u * t.h, 1.11)
    if (i) mesh.quad(n - 2, n - 1, n, n + 1)
    prev = pin
  }
}

// The eye stays pinned while the gill plate closes under the new brow.
// Stretch the two sides of the socket independently: first the cheek
// grows back into the neck, then the muzzle projects beyond the barbels.
function plate(
  m: Mesh,
  t: Tile,
  eye: Pose,
  front: number,
  back: number,
  height: number
) {
  const cut = 225 / t.w
  const n = m.used
  for (const u of [0, cut, 1]) {
    for (const v of [0, 1]) {
      const p = local(
        eye,
        (u * t.w - 225) * (u < cut ? front : back),
        (v * t.h - 160) * height
      )
      m.point(p.x, p.y, t.x + u * t.w, t.y + v * t.h, 1)
    }
  }
  m.quad(n, n + 1, n + 2, n + 3)
  m.quad(n + 2, n + 3, n + 4, n + 5)
}
export function headAngle(
  p: number,
  g: Growth,
  tall: boolean,
  look: number,
  t: number
) {
  const sweep = 1 - ease(0.253, 0.445, p)
  const sway = look * 0.08 + 0.057 * Math.sin(t * 1.34)
  const rest =
    (tall ? 1.15 : 0) * (1 - sweep) + sweep * 0.72 - 0.25 * g.turn + 0.25 + sway
  // Follow the climb without inheriting a full rotation from its tangent.
  const pitch = Math.min(
    0.86,
    0.33 + 0.435 * ease(0.045, 0.151, g.flight) + sway
  )
  const angle = mix(rest, pitch, ease(0, 0.052, g.flight))
  return mix(angle, Math.min(0.86, angle), ease(0.733, 0.75, p))
}
export function head(
  m: Mesh,
  a: Mask,
  carp: Carp,
  rings: Ring[],
  g: Growth,
  motion: Motion,
  p: number,
  tall: boolean
) {
  const r = rings[0]!
  const t = motion.time
  const threadInk = carp.filament
  const lead = ease(0, 0.052, g.flight)
  const pose = {
    x: r.x,
    y: r.y,
    scale:
      (tall ? 0.331 : unit) * mix(1, r.r / 36, lead) * (0.89 + 0.11 * g.turn),
    angle: headAngle(p, g, tall, motion.look.value, t),
  }
  const fish = {
    x: r.x + (12 * r.r) / 111,
    y: r.y - (19 * r.r) / 111,
    scale: r.r / 111,
    angle: Math.atan2(-r.nx, r.ny) - 0.43,
  }
  const oldEye = local(fish, -99, -46)
  const socketPos = local(pose, -74, 34)
  const eye = {
    ...pose,
    x: mix(oldEye.x, socketPos.x, g.mask),
    y: mix(oldEye.y, socketPos.y, g.mask),
  }
  const gill = 1 - ease(0.255, 0.376, p)
  const snout = ease(0.202, 0.387, p)
  const temple = ease(0.218, 0.322, p)
  const brow = ease(0.237, 0.368, p)
  const depth = ease(0.216, 0.352, p)
  const hinge = ease(0.231, 0.403, p)
  function pivot(x: number, y: number) {
    return {
      ...eye,
      ...local(eye, (x - 239) * (x < 239 ? snout : temple), (y - 417) * depth),
    }
  }
  const jaw =
    (0.61 + 0.07 * Math.sin(t * 1.65) * (1 - g.roar)) * hinge + 0.39 * g.roar
  const wind = motion.mane.value + 0.11 * Math.sin(t * 1.8)
  const locks = (0.44 + 0.56 * g.mane) * temple
  const chin = pivot(201 + 22 * (1 - g.turn), 462 + jaw * 133)
  // Skin and mouth share the same hinge, not two images fading over one another.
  if (gill > 0) {
    const root = { ...fish, scale: fish.scale * gill, x: eye.x, y: eye.y }
    const lip = { ...root, ...local(root, -91, 37) }
    m.stamp(
      carp.lip,
      lip,
      -116,
      -123,
      145,
      170,
      0.07 - 0.1 * Math.cos(t * 2.88)
    )
    m.stamp(carp.head, root, -197, -174, 394, 375)
  }
  const whisker = (far: boolean) => {
    const x = far ? 64 : 162
    const y = far ? 502 : 493
    const grown = pivot(x, y)
    const root = local(
      { ...fish, x: eye.x, y: eye.y, scale: fish.scale * gill },
      far ? -161 : -121,
      far ? -56 : -26
    )
    const bud = ease(0.275, 0.317, p)
    const lip = {
      ...eye,
      x: mix(root.x, grown.x, bud),
      y: mix(root.y, grown.y, bud),
    }
    const start = local(lip, -x, -y)
    const base = local(fish, far ? -260 : -220, far ? -102 : -72)
    const barbel = {
      ...fish,
      x: fish.x + lip.x - base.x,
      y: fish.y + lip.y - base.y,
    }
    thread(
      m,
      threadInk,
      { ...eye, ...start },
      far ? farWhisker : nearWhisker,
      0.21 + 0.79 * g.whisker,
      motion.whiskers.value,
      far ? t * 1.3 : t * 1.37,
      barbel,
      snout,
      lead
    )
  }
  // The long, far filament shares a lip with the near barbel.
  // Bring it back behind the mane as the two whiskers stream out.
  if (g.mane && lead < 1) {
    const root = pivot(0, 0)
    thread(
      m,
      threadInk,
      root,
      streamer,
      g.mane * (1 - lead),
      motion.whiskers.value,
      t * 1.76
    )
  }
  whisker(true)
  if (brow > 0) {
    m.stamp(
      a.hair,
      pivot(176, 388),
      -31 * locks,
      -83 * locks,
      311 * locks,
      214 * locks,
      -0.94 + 0.22 * wind,
      1.14
    )
    m.stamp(
      a.hair,
      pivot(323, 418),
      -46 * locks,
      -174 * locks,
      431 * locks,
      354 * locks,
      -0.18 + 0.23 * wind,
      1.13
    )
    m.stamp(
      a.hair,
      chin,
      -28 * locks,
      -66 * locks,
      164 * locks,
      145 * locks,
      1.05 + 0.25 * wind
    )
    // Tines break out only after the first, squat antler bud.
    const width = g.horn ** 0.67
    m.stamp(
      a.far,
      pivot(190, 356),
      -57 * width,
      -294 * g.horn,
      144 * width,
      334 * g.horn,
      -0.03 * wind
    )
    if (jaw > 0) {
      m.stamp(
        a.mouth,
        pivot(123 + 22 * (1 - g.turn), 462),
        0,
        -45 * jaw,
        252 * snout,
        288 * jaw
      )
      m.stamp(a.teeth, pivot(44, 455), 0, 0, 274 * snout, 120 * hinge)
    }
    if (snout > 0) plate(m, a.face, eye, snout, temple, depth)
    m.stamp(
      a.near,
      pivot(294, 337),
      -50 * width,
      -326 * g.horn,
      305 * width,
      359 * g.horn,
      0.015 * wind
    )
    // The same iris is hooded by the brow before it ignites.
    const iris = ease(0.216, 0.26, p) * (1 - ease(0.29, 0.357, p))
    if (iris > 0)
      m.stamp(carp.iris, eye, -31 * iris, -28 * iris, 62 * iris, 58 * iris)
    if (g.fire) m.stamp(a.flame, pivot(109, 367), 0, 0, 188, 99, 0, 1, g.fire)
    m.stamp(
      a.ridge,
      eye,
      -167 * brow,
      -125 * brow - 27 * (1 - brow),
      295 * brow,
      143 * brow
    )
  }
  whisker(false)
}

export type Point = { x: number; y: number }
export type Ring = Point & {
  nx: number
  ny: number
  r: number
  station: number
  light: number
  route: number
  bank: number
  depth: number
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export function ease(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function growth(p: number) {
  const at = (a: number, b: number) => ease(a, b, p)
  const fly = clamp((p - 0.75) / 0.25)
  return {
    whisker: at(0.187, 0.333),
    horn: at(0.241, 0.425),
    mask: at(0.208, 0.398),
    length: at(0.295, 0.59),
    fin: at(0.39, 0.59),
    tail: at(0.358, 0.577),
    legs: [
      at(0.551, 0.648),
      at(0.551, 0.653),
      at(0.551, 0.657),
      at(0.551, 0.66),
    ],
    claw: at(0.56, 0.67),
    mane: at(0.577, 0.684),
    fire: at(0.634, 0.687),
    turn: at(0.637, 0.716),
    roar: at(0.666, 0.73),
    flight: fly * fly * (1.45 - 0.45 * fly),
    leap: at(0.114, 0.185),
    strike: at(0.161, 0.179) * (1 - at(0.207, 0.247)),
  }
}
export const heldPose = 0.732
export type Growth = ReturnType<typeof growth>
type Knots = [number, number][]
// Koi poses in pen units. Only the interpolated, arc-spaced sweep is drawn.
const fish: Knots = [
  [342, 145],
  [407, 169],
  [471, 200],
  [523, 242],
  [529, 295],
  [508, 334],
  [485, 370],
  [495, 410],
  [509, 431],
  [561, 439],
  [608, 439],
  [643, 437],
  [666, 429],
]
// x, y, apparent radius and key light at each turn in depth. All of
// the coils, including the return in shadow, belong to this one spline.
const sky: [number, number, number, number][] = [
  [750, 612, 96, 1.02],
  [939, 518, 108, 1],
  [1150, 474, 115, 1.08],
  [1375, 535, 124, 1.06],
  [1491, 684, 141, 1],
  [1513, 860, 148, 1],
  [1391, 1035, 146, 1],
  [1142, 1145, 146, 1],
  [814, 1176, 137, 1],
  [504, 1107, 124, 0.98],
  [292, 954, 117, 0.95],
  [213, 748, 112, 0.84],
  [255, 538, 99, 0.53],
  [419, 383, 84, 0.39],
  [680, 285, 76, 0.25],
  [921, 284, 70, 0.165],
  [1142, 364, 68, 0.135],
  [1321, 565, 66, 0.138],
  [1421, 794, 70, 0.147],
  [1254, 977, 74, 0.158],
  [1100, 951, 74, 0.18],
  [1073, 760, 76, 0.207],
  [1184, 519, 76, 0.223],
  [1354, 351, 72, 0.262],
  [1571, 271, 69, 0.44],
  [1793, 299, 66, 0.56],
  [1954, 389, 62, 0.59],
  [2043, 540, 60, 0.49],
  [2049, 717, 56, 0.36],
  [1960, 846, 52, 0.4],
  [1743, 929, 48, 0.44],
  [1695, 1074, 45, 0.52],
  [1834, 1209, 40, 0.59],
  [2061, 1247, 35, 0.69],
  [2290, 1174, 29, 0.73],
  [2405, 1047, 22, 0.74],
  [2393, 882, 17, 0.72],
  [2396, 804, 11, 0.7],
  [2535, 739, 8, 0.69],
  [2580, 680, 6, 0.66],
  [2568, 626, 4, 0.68],
  [2517, 598, 2, 0.6],
  [2435, 613, 0.4, 0.6],
]
export const unit = 1000 / 2688
const river: Knots = [
  [190, 247],
  [252, 283],
  [312, 330],
  [354, 412],
  [334, 474],
  [260, 526],
  [191, 588],
  [190, 661],
  [231, 713],
  [295, 758],
  [320, 779],
  [347, 794],
  [362, 814],
]
// Tilt and compact the same knot sequence in portrait. The long tip
// can fall beneath the main loop rather than shrinking the whole figure.
function project(x: number, y: number, portrait: boolean) {
  if (!portrait) return { x: x * unit, y: y * unit }
  return { x: 280 - (y - 758) * 0.347, y: 36 + x * 0.343 }
}
const { sin, cos, hypot } = Math
function spline(a: number, b: number, c: number, d: number, t: number) {
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  )
}
export const segments = 512

export function spine(
  p: number,
  g: Growth,
  phase: number,
  portrait: boolean,
  drift: number,
  lag: number
) {
  const base = portrait ? river : fish

  const drive =
    ease(0, 0.063, p) * 91 -
    ease(0.063, 0.098, p) * 59 +
    ease(0.098, 0.147, p) * 55
  const rise = (126 - drive - 59 * g.leap) * (portrait ? 1.52 : 1)
  const swim = (1 - g.leap) * 0.48 + 0.19
  const wave = phase + p * 59
  const stretch = ease(0.291, 0.396, p)
  // Let the first turn open before paying out the return and tail.
  // The tip, not a new body segment, draws the next piece of the coil.
  const extent =
    3.7 +
    8.6 * ease(0.331, 0.487, p) +
    16.3 * ease(0.448, 0.551, p) +
    13.4 * ease(0.526, 0.604, p)
  const raw = base.map(([x, y], i) => {
    const u = i / (base.length - 1)
    const tail = u ** 3
    const kick = swim * sin(wave - u * 7 + lag * u) * (13 + tail * 46)

    return {
      x: x + kick + (portrait ? 0 : 60 * (1 - g.leap)),
      y:
        y +
        cos(wave - u * 6) * swim * (5 + 32 * tail) +
        rise * (1 - 0.68 * u * u) +
        u * 38 * Math.sin(g.leap * Math.PI),
    }
  })
  const air = sky.map(([px, py], i) => {
    const u = i / (sky.length - 1)
    const pos = project(px, py, portrait)
    const wind = phase * 0.72 + 24 * (p - heldPose) - u * 14 - lag * u
    const w = (7 + 13 * u ** 3) * (1 + 0.6 * g.flight)
    const breathe = sin(phase * 0.66 + 16 * p - i * 0.25)
    return {
      x: pos.x + w * sin(wind) + 4 * breathe + 10 * lag * u ** 3,
      y:
        pos.y +
        w * cos(wind * 0.96) +
        3 * breathe +
        10 * (1 - g.turn) * (1 - u),
    }
  })
  function at(points: Point[], f: number) {
    const n = Math.min(points.length - 2, Math.floor(f))
    const a = points[Math.max(0, n - 1)]!
    const b = points[n]!
    const c = points[n + 1]!
    const d = points[Math.min(points.length - 1, n + 2)]!
    return {
      x: spline(a.x, b.x, c.x, d.x, f - n),
      y: spline(a.y, b.y, c.y, d.y, f - n),
    }
  }
  const knots = raw.map(({ x, y }, i) => {
    if (!i || i === raw.length - 1) return { x, y }
    const a = raw[i - 1]!
    const b = raw[i + 1]!
    return {
      x: x + (a.x + b.x - 2 * x) * 0.18,
      y: y + (a.y + b.y - 2 * y) * 0.18,
    }
  })
  // Re-space by arc length. Normals and material coordinates use the same rings.
  const points: Point[] = []
  const arc: number[] = []
  let length = 0
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const water = at(knots, t * (knots.length - 1))
    const skyward = at(air, t * extent)
    const x =
      mix(water.x, skyward.x, stretch) + drift * (1 - t) * (1 - 0.78 * g.length)
    const y = mix(water.y, skyward.y, stretch)
    const prev = points[i - 1]
    if (prev) length += hypot(x - prev.x, y - prev.y)
    points.push({ x, y })
    arc.push(length)
  }
  const rings: Ring[] = []
  let k = 1
  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const distance = t * length
    while (k < segments && arc[k]! < distance) k++
    const w = (distance - arc[k - 1]!) / (arc[k]! - arc[k - 1]!)
    const a = points[k - 1]!
    const b = points[k]!
    const carp =
      38 +
      5 * ease(0, 0.12, t) +
      11 * sin(t * 5.6) * (1 - ease(0.25, 0.6, t)) -
      28 * ease(0.23, 1, t)
    const station = ((k - 1 + w) * extent) / segments
    const index = Math.min(sky.length - 2, Math.floor(station))
    const near = sky[index]!
    const far = sky[index + 1]!
    const f = station - index
    const radius = mix(near[2], far[2], f) * (portrait ? 0.326 : unit)
    const light = mix(near[3], far[3], f)
    const r =
      mix(carp, radius, ease(0.308, 0.435, p)) *
      (1 -
        0.998 *
          ease(mix(0.84, 0.61, ease(0.37, 0.446, p)), 1, t) *
          ease(0.31, 0.389, p) *
          (1 - ease(32, 40, extent)))
    rings.push({
      x: mix(a.x, b.x, w),
      y: mix(a.y, b.y, w),
      nx: 0,
      ny: 0,
      r,
      station,
      light: mix(1, light, g.length),
      bank: 0,
      route: 0,
      depth: 0,
    })
  }
  if (g.flight > 0) travel(rings, length, g.flight, phase, portrait)
  for (let i = 0; i <= segments; i++) {
    const a = rings[Math.max(0, i - 2)]!
    const b = rings[Math.min(segments, i + 2)]!
    const m = hypot(b.x - a.x, b.y - a.y)
    const ring = rings[i]!
    ring.nx = (a.y - b.y) / m
    ring.ny = (b.x - a.x) / m
    // Ortho projection. The far, darker return recedes behind the lit
    // plane; this is the axis used by the caster under each reaching paw.
    ring.depth = 88 * (ring.light - 1)
  }
  if (g.flight > 0) bankScaleField(rings)
  return rings
}

// In flight use the screen horizon, not a fixed side of the moving
// spline, for the belly. Average the tangent over eight radii of arc.
// The turn then passes *behind* the tube instead of cutting a chevron
// across its visible face.
function bankScaleField(rings: Ring[]) {
  const arc = new Float32Array(rings.length)
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1]!
    const b = rings[i]!
    arc[i] = arc[i - 1]! + hypot(b.x - a.x, b.y - a.y)
  }
  for (let i = 0; i < rings.length; i++) {
    const r = rings[i]!
    const span = 4 * Math.max(6, r.r)
    let lo = i
    let hi = i
    while (lo > 0 && arc[i]! - arc[lo]! < span) lo--
    while (hi < segments && arc[hi]! - arc[i]! < span) hi++
    const a = Math.max(arc[0]!, arc[i]! - span)
    const b = Math.min(arc[segments]!, arc[i]! + span)
    // Interpolate at exact arc distances so the lighting doesn't pop
    // as a sampling window advances by a ring.
    const x0 = mix(
      rings[lo]!.x,
      rings[lo + 1]!.x,
      (a - arc[lo]!) / (arc[lo + 1]! - arc[lo]!)
    )
    const x1 = mix(
      rings[hi - 1]!.x,
      rings[hi]!.x,
      (b - arc[hi - 1]!) / (arc[hi]! - arc[hi - 1]!)
    )
    const slope = (x1 - x0) / Math.max(1, b - a)
    r.bank = Math.min(1, Math.max(-1, slope))
  }
}
export function liftOff(flight: number) {
  return ease(0, 0.042, flight)
}

// Negative distances are in front of the head. The new stretch passes
// close to the camera, then banks upwards out of sight. Every material
// point (including the leg sockets) advances the same distance.
type Waypoint = [number, number, number, number]
const bank: Waypoint[] = [
  [172, 366, 57, 1.14],
  [-10, 237, 52, 1.04],
  [-5, 28, 43, 0.83],
  [199, -151, 30, 0.51],
  [285, -381, 14, 0.16],
]
const climb: Waypoint[] = [
  [149, 234, 52, 1.09],
  [102, -31, 42, 0.98],
  [111, -348, 23, 0.4],
]
const foreground: Waypoint[] = [
  [393, 292, 54, 1.08],
  [555, 169, 62, 1.13],
  [712, 129, 66, 1.08],
  [844, 194, 63, 1.03],
  [885, 329, 59, 0.98],
  [821, 454, 53, 0.9],
  [654, 508, 51, 0.84],
  [456, 490, 46, 0.83],
  [209, 535, 39, 0.73],
  [80, 734, 33, 0.61],
  [112, 979, 25, 0.48],
]
const upright: Waypoint[] = foreground.map(([x, y, r, l]) => [
  542 - 0.933 * y,
  36 + 0.925 * x,
  r * 0.9,
  l,
])
function projectTrack(path: Waypoint[], s: number, previous: Waypoint) {
  const pos = Math.max(0, s)
  let k = 0
  let offset = 0
  while (k < path.length - 2) {
    const a = path[k]!
    const b = path[k + 1]!
    const d = hypot(b[0] - a[0], b[1] - a[1])
    if (offset + d >= pos) break
    offset += d
    k++
  }
  const a = path[k - 1] ?? previous
  const b = path[k]!
  const c = path[k + 1]!
  const d = path[Math.min(k + 2, path.length - 1)]!
  const u = (pos - offset) / hypot(c[0] - b[0], c[1] - b[1])
  if (u > 1)
    return {
      x: c[0],
      y: c[1] + (u - 1) * (c[1] < 0 ? -205 : 190),
      r: c[2],
      light: c[3],
    }
  return {
    x: spline(a[0], b[0], c[0], d[0], u),
    y: spline(a[1], b[1], c[1], d[1], u),
    r: mix(b[2], c[2], u),
    light: mix(b[3], c[3], u),
  }
}
const wideExit: [number, number, number][] = [
  [1080, 481, 498],
  [1310, 150, 699],
  [1520, -306, 790],
  [1700, -530, 100],
  [1930, 12, -388],
  [2160, 939, -360],
  [2440, 1570, 181],
  [2670, 1580, 748],
  [3350, 2200, 1200],
]
function travel(
  rings: Ring[],
  length: number,
  flight: number,
  phase: number,
  portrait: boolean
) {
  const route = portrait ? climb : bank
  const reveal = ease(0.003, 0.128, flight)
  const bend = portrait ? upright : foreground
  const root = rings[0]!
  const base = bend[0]!
  const start: Waypoint = [
    mix(root.x, base[0], reveal),
    mix(root.y, base[1], reveal),
    mix(root.r, base[2], reveal),
    1.08,
  ]
  const leading = [start, ...route]
  const advance = (length + (portrait ? 515 : 820)) * flight ** 1.21
  const spacing = length / segments
  for (let i = segments; i >= 0; i--) {
    const r = rings[i]!
    const s = i * spacing - advance
    r.route = s
    const taper = 1 - 0.998 * ease(0.724, 1, i / segments)
    const track = projectTrack(
      s < 0 ? leading : bend,
      Math.abs(s),
      s < 0 ? bend[1]! : leading[1]!
    )
    const wind = phase * 0.83 - i * 0.023 + flight * 11
    const wave = sin(wind) * reveal
    const wx = wave * 26
    const wy = cos(wind * 1.23) * reveal * 20
    if (s >= 0) {
      const index = s / spacing
      const k = Math.min(segments - 1, Math.floor(index))
      const a = rings[k]!
      const b = rings[k + 1]!
      const f = index - k
      const oldX = mix(a.x, b.x, f)
      const oldY = mix(a.y, b.y, f)
      const open = ease(1060, 1610, portrait ? s * 1.073 : s)
      const far = ease(0.013, 0.048, flight)
      const cue = mix(reveal, far, open)
      const exit = wideExit
      const v = portrait ? s * 1.073 : s
      if (v > exit[0]![0]) {
        let n = 1
        while (n < exit.length - 1 && v > exit[n]![0]) n++
        const left = exit[n - 1]!
        const right = exit[n]!
        const q = (v - left[0]) / (right[0] - left[0])
        const f = ease(exit[0]![0], exit[1]![0], v)
        // Round the route through the distant bends as well. A linear
        // corner there can fold the scale strip as it passes the left edge.
        const prev = exit[n - 2] ?? left
        const next = exit[n + 1] ?? right
        const x = spline(prev[1], left[1], right[1], next[1], q)
        const y = spline(prev[2], left[2], right[2], next[2], q)
        track.x = mix(track.x, portrait ? 542 - 0.933 * y : x, f)
        track.y = mix(track.y, portrait ? 36 + 0.925 * x : y, f)
      }
      const bankOut =
        ease(665, 1080, v) * (1 - ease(1200, 1700, v)) * sin(reveal * Math.PI)
      // Keep the inside return outside the frame while it changes from
      // a rising to a descending tangent. Don't pinch the tube in view.
      const peel =
        555 *
        ease(0.001, 0.018, flight) *
        (1 - ease(0.046, 0.102, flight)) *
        ease(770, 1140, v) *
        (1 - ease(1860, 2230, v))
      r.x =
        mix(oldX, track.x, cue) +
        wx -
        (portrait ? 169 : 461) * bankOut -
        (portrait ? 0 : peel)
      r.y =
        mix(oldY, track.y, cue) +
        wy +
        (portrait ? -462 : 157) * bankOut -
        (portrait ? peel : 0)
      r.r = mix(r.r, track.r * taper, cue)
      r.light = mix(mix(a.light, b.light, f), track.light, cue)
    } else {
      r.x = track.x + wx
      r.y = track.y + wy
      r.r = track.r * taper
      r.light = track.light
    }
    // Lead the beard clear of the lower coil on the first beat. This
    // small local lift follows the nose, not the whole path.
    const lift = ease(0, 0.014, flight) * (1 - ease(0.063, 0.149, flight))
    r.y -= lift * (1 - ease(0.002, 0.145, i / segments)) * (portrait ? 58 : 110)
    // As the near turn banks toward us the return remains in shadow.
    const near = 1 - ease(212, 910, s)
    const reflected =
      mix(0.265, 1, near) * (0.75 + 0.25 * ease(0.6, 0.98, i / segments))
    r.light *= mix(1, reflected + 0.24 * near, reveal)
  }
}

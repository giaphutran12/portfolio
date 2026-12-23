import { clamp, mix, rise } from '@/components/effects/koi/numbers'
import { type Dot, type Growing, MARKS, WHISKERS } from './head-drawing'
import { cutShape, type InkMesh, KIND, PAINTS, type Paint } from './ink-mesh'
import type { Hold } from './rope'
import type { Vec3 } from './vectors'

/** Where the neck enters the drawing of the head, and which way it points. */
const NAPE = { x: 880, y: 556 } as const
const AHEAD = { x: -0.93, y: 0.3676 } as const
/** Half the width of the body at the nape in the drawing. */
export const NAPE_HALF = 66
const HINGE = { x: 748, y: 700 } as const
/** How far the drawn jaw has to turn to shut, in radians. */
const SHUT = 0.36
/** A koi's head is this much shorter than the dragon's. */
const KOI_LENGTH = 0.37

/** How grown each part is, 0 to 1. */
export interface HeadGrowth {
  /** From the wedge of a koi to the skull of a dragon. */
  skull: number
  antlers: number
  mane: number
  whiskers: number
  fangs: number
  /** 0 the dark eye of a fish, 1 burning. */
  eyes: number
}

export interface HeadStance {
  /** 0 shut, 1 as drawn. */
  jaw: number
  /** Turned a little to us or away, -1 to 1, for the pointer. */
  yaw: number
  nod: number
  /**
   * Rolled around its own length, in radians: 0 as drawn, looking left, and pi
   * seen from its other side, looking right.
   */
  roll: number
  /** Turned further than the neck, in radians. */
  lead: number
}

const ROOTS: Partial<Record<Growing, readonly [number, number]>> = {
  antlerFar: [622, 566],
  antlerNear: [746, 560],
  ear: [790, 602],
}

/** Top and bottom of the drawn head along its length, once the jaw is shut. */
const TOP = [70, 92, 92, 62, 26, 20, -4] as const
const LOW = [74, 112, 122, 116, 96, 72, 44] as const
/** The same for the koi: a wedge with a round nose. */
const WEDGE = [66, 66, 63, 57, 48, 35, 12] as const
/** How far the middle of the koi's head hangs below the line of its neck. */
const DROOP = [0, 0, -1, -4, -8, -13, -18] as const
const REACH = 420

const along = (table: readonly number[], share: number) => {
  const place = clamp(share) * (table.length - 1)
  const i = Math.min(table.length - 2, Math.floor(place))
  return mix(table[i] ?? 0, table[i + 1] ?? 0, place - i)
}

interface Outline {
  part: Growing
  paint: Paint
  isShade: boolean
  isWash: boolean
  spots: Float32Array
  /** The first dot, around which small things grow. */
  root: readonly [number, number]
  triangles: Uint16Array | null
  edge: number
  half: number
  seed: number
}

interface Swing {
  x: number
  y: number
  vx: number
  vy: number
  isSet: boolean
}

const newSwing = (): Swing => ({ x: 0, y: 0, vx: 0, vy: 0, isSet: false })

const SHADES: ReadonlySet<Paint> = new Set<Paint>([
  PAINTS.sand,
  PAINTS.stone,
  PAINTS.ash,
])

const DARK: ReadonlySet<Paint> = new Set<Paint>([
  PAINTS.bark,
  PAINTS.umber,
  PAINTS.tongue,
  PAINTS.line,
])

function smooth(dots: readonly Dot[], isClosed: boolean, gap: number) {
  const out: number[] = []
  const total = dots.length
  const read = (i: number): Dot =>
    dots[isClosed ? (i + total) % total : clamp(i, 0, total - 1)] ?? [0, 0]
  const last = isClosed ? total : total - 1
  for (let i = 0; i < last; i++) {
    const b = read(i)
    const c = read(i + 1)
    const a = b[2] ? b : read(i - 1)
    const d = c[2] ? c : read(i + 2)
    const steps = Math.max(
      1,
      Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / gap)
    )
    for (let step = 0; step < steps; step++) {
      const t = step / steps
      for (const k of [0, 1] as const) {
        out.push(
          0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
        )
      }
    }
  }
  if (!isClosed)
    out.push(
      ...read(total - 1)
        .slice(0, 2)
        .map(Number)
    )
  return Float32Array.from(out)
}

const middleOf = (dots: readonly Dot[]): readonly [number, number] => {
  const [a, , c] = dots
  const b = dots.at(-1)
  if (dots.length === 3 && a && c) return [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]
  return a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : [0, 0]
}

const KOI_GILL: readonly (readonly [number, number])[] = [
  [16, 56],
  [34, 34],
  [40, 4],
  [34, -28],
  [14, -56],
]
const KOI_MOUTH: readonly (readonly [number, number])[] = [
  [155, -20],
  [140, -27],
  [122, -26],
]

/**
 * The head of the one creature. A koi's head and a dragon's head are the same
 * strokes in other places: they are bent into the wedge of a fish, and let go.
 */
export class Head {
  private marks: Outline[]
  private swings: Swing[]
  private whiskers: {
    spots: Float32Array
    half: number
    isHair: boolean
    mid: Swing
    tip: Swing
  }[]
  private clock = 0
  private growth: HeadGrowth = {
    skull: 1,
    antlers: 1,
    mane: 1,
    whiskers: 1,
    fangs: 1,
    eyes: 1,
  }
  private place = {
    x: 0,
    y: 0,
    z: 0,
    cos: 1,
    sin: 0,
    scale: 1,
    lean: 1,
    over: 0,
  }
  stance: HeadStance = { jaw: 1, yaw: 0, nod: 0, roll: 0, lead: 0 }
  flat = new Float32Array(2400)
  private line: Vec3[] = Array.from({ length: 160 }, (): Vec3 => [0, 0, 0])

  constructor() {
    this.marks = MARKS.map((mark, i): Outline => {
      const isClosed = mark.as === 'fill'
      const paint = PAINTS[mark.paint ?? 'line']
      const spots = smooth(mark.dots, isClosed, mark.as === 'lock' ? 14 : 7)
      return {
        part: mark.part,
        paint,
        isShade: isClosed && SHADES.has(paint),
        isWash: mark.as === 'line' && mark.isWash === true,
        spots,
        root:
          mark.as === 'fill'
            ? middleOf(mark.dots)
            : [mark.dots[0]?.[0] ?? 0, mark.dots[0]?.[1] ?? 0],
        triangles: isClosed ? cutShape(spots) : null,
        edge: mark.as === 'fill' ? (mark.edge ?? 0) : 0,
        half: mark.as === 'fill' ? 0 : mark.wide / 2,
        seed: ((i * 0.618) % 1) * 7 + (mark.as === 'lock' ? 10 : 0),
      }
    })
    this.swings = this.marks.map(newSwing)
    this.whiskers = WHISKERS.map(({ dots, wide, isHair = false }) => ({
      isHair,
      spots: smooth(dots, false, 16),
      half: wide / 2,
      mid: newSwing(),
      tip: newSwing(),
    }))
  }

  /** It was put down somewhere else: nothing swings from there to here. */
  settle() {
    for (const swing of this.swings) swing.isSet = false
    for (const { mid, tip } of this.whiskers) {
      mid.isSet = false
      tip.isSet = false
    }
  }

  private amountOf(part: Growing): number {
    const { skull, antlers, mane, fangs, eyes } = this.growth
    if (part === 'antlerFar' || part === 'antlerNear') return antlers
    if (part === 'mane' || part === 'beard') return mane
    if (part === 'brow') return clamp(skull * 1.4 - 0.4)
    if (part === 'fang' || part === 'fangLow') return fangs
    if (part === 'ear') return clamp(skull * 1.6 - 0.6)
    if (part === 'eye')
      return clamp(skull * 1.3 - 0.1, 0.02) * mix(0.8, 1, eyes)
    return 1
  }

  /** From the drawing to the page. */
  private put(x0: number, y0: number, part: Growing, into: Vec3, at = 0) {
    const { stance, growth, place } = this
    let x = x0
    let y = y0
    if (part === 'jaw' || part === 'fangLow' || part === 'beard') {
      const angle = (1 - stance.jaw) * SHUT
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const dx = x - HINGE.x
      const dy = y - HINGE.y
      x = HINGE.x + dx * cos - dy * sin
      y = HINGE.y + dx * sin + dy * cos
    }
    const rx = x - NAPE.x
    const ry = y - NAPE.y
    let far = rx * AHEAD.x + ry * AHEAD.y
    let high = rx * -AHEAD.y + ry * AHEAD.x
    const share = far / REACH
    const reach = high > 0 ? along(TOP, share) : along(LOW, share)
    const round = Math.sqrt(Math.max(0, 1 - (high / (reach + 30)) ** 2))
    if (growth.skull < 1) {
      const koiFar = far > 0 ? far * KOI_LENGTH : far * 0.2
      const top = along(TOP, share)
      const low = along(LOW, share)
      const inside = (high - (top - low) / 2) / ((top + low) / 2)
      const koiHigh =
        clamp(inside, -0.97, 0.97) * along(WEDGE, share) + along(DROOP, share)
      const k = growth.skull
      far = mix(koiFar, far, k)
      high = mix(koiHigh, high, k)
    }
    const { scale, cos, sin } = place
    far += round * 52 * stance.yaw * 0.5
    high += round * 40 * stance.nod * 0.5
    high = high * place.lean + round * 34 * place.over
    const lx = (far * AHEAD.x - high * AHEAD.y) * scale
    const ly = (far * AHEAD.y + high * AHEAD.x) * scale
    into[0] = place.x + lx * cos - ly * sin
    into[1] = place.y + lx * sin + ly * cos
    into[2] = place.z + at
  }

  /** `hold` is the front end of the rope. */
  draw(
    mesh: InkMesh,
    hold: Hold,
    seconds: number,
    { growth, stance }: { growth: HeadGrowth; stance: HeadStance }
  ) {
    this.clock += seconds
    this.growth = growth
    this.stance = stance
    const scale = hold.half / NAPE_HALF
    const turn =
      Math.atan2(-hold.back[1], -hold.back[0]) -
      Math.atan2(AHEAD.y, AHEAD.x) +
      stance.lead
    this.place = {
      x: hold.at[0],
      y: hold.at[1],
      z: hold.at[2] + hold.half * 1.6,
      cos: Math.cos(turn),
      sin: Math.sin(turn),
      scale,
      lean: turnedOver(Math.cos(stance.roll)),
      over: Math.sin(stance.roll),
    }
    const { light } = hold
    if (growth.skull < 0.98) this.wedge(mesh, light)
    for (const [i, mark] of this.marks.entries()) {
      if (mark.triangles) this.fill(mesh, mark, light)
      else this.stroke(mesh, mark, i, { light, seconds })
    }
    if (growth.skull < 0.98) this.fish(mesh, light)
    for (const whisker of this.whiskers) {
      this.whisker(mesh, whisker, light, seconds)
    }
  }

  private fill(mesh: InkMesh, mark: Outline, light: number) {
    const { part, spots, triangles, edge, isShade } = mark
    const { skull, eyes } = this.growth
    const grown = Math.min(
      this.amountOf(part),
      DARK.has(mark.paint) ? rise(0.1, 0.5, skull) : rise(0.02, 0.1, skull)
    )
    if (grown <= 0.01 || !triangles) return
    const [rx, ry] = ROOTS[part] ?? mark.root
    const isGrowing = grown < 1
    const total = spots.length / 2
    const { flat, line, place } = this
    for (let i = 0; i < total; i++) {
      const x0 = spots[i * 2] ?? 0
      const y0 = spots[i * 2 + 1] ?? 0
      const spot = line[i % 160]
      if (!spot) continue
      this.put(
        isGrowing ? rx + (x0 - rx) * grown : x0,
        isGrowing ? ry + (y0 - ry) * grown : y0,
        part,
        spot
      )
      flat[i * 2] = spot[0]
      flat[i * 2 + 1] = spot[1]
    }
    if (edge > 0 && total < 160) {
      const [first, second] = line
      const points = line.slice(0, total)
      if (first && second) points.push(first, second)
      const half = edge * place.scale * mix(0.6, 1, skull)
      mesh.ribbon(points, {
        kind: KIND.line,
        paint: PAINTS.line,
        light: 1,
        seed: 0,
        half: () => half,
      })
    }
    let { paint } = mark
    if (isShade && skull < 1) paint = blendPaint(PAINTS.cream, paint, skull)
    if (part === 'eye' && paint === PAINTS.red) {
      paint = blendPaint(PAINTS.line, paint, eyes)
    }
    mesh.shape(flat.subarray(0, total * 2), triangles, {
      paint,
      light,
      seed: mark.seed,
      z: place.z,
    })
  }

  private stroke(
    mesh: InkMesh,
    mark: Outline,
    index: number,
    { light, seconds }: { light: number; seconds: number }
  ) {
    const { part, spots, half, seed, paint, isWash } = mark
    const isLock = seed >= 10
    const grown = this.amountOf(part)
    const { skull } = this.growth
    const show = isLock ? grown : grown * rise(0.25, 0.9, skull)
    if (show <= 0.01) return
    const total = spots.length / 2
    const points = this.line.slice(0, total)
    const isLoose = isLock && part !== 'skull'
    const late = isLock ? clamp(grown * 1.35 - (seed % 1) * 0.35) : 1
    const [rx, ry] = ROOTS[part] ?? mark.root
    const by = isLock ? late : grown
    for (let i = 0; i < total; i++) {
      const spot = points[i]
      if (!spot) continue
      this.put(
        rx + ((spots[i * 2] ?? 0) - rx) * by,
        ry + ((spots[i * 2 + 1] ?? 0) - ry) * by,
        part,
        spot
      )
    }
    const { scale } = this.place
    if (isLoose) this.swing(points, this.swings[index], { seconds, seed })
    const wide = half * scale * Math.min(1, show * 1.4)
    const pen = isWash ? KIND.wash : KIND.line
    if (isLoose && half > 9) this.wisps(mesh, points, { wide, seed, light })
    mesh.ribbon(points, {
      kind: isLock ? KIND.hair : pen,
      paint,
      light,
      seed,
      half: isLock
        ? (t) =>
            wide * Math.min(1, 0.55 + t * 2.2) * (1 - t ** 1.9) ** 0.9 + 0.2
        : (t) => wide * Math.min(1, 0.25 + t * 5, 0.25 + (1 - t) * 5),
    })
  }

  /** Thinner strands that leave a thick lock on both sides. */
  private wisps(
    mesh: InkMesh,
    points: readonly Vec3[],
    { wide, seed, light }: { wide: number; seed: number; light: number }
  ) {
    const total = points.length - 1
    for (const [k, side] of [-1, 1].entries()) {
      const odd = (seed * 3.7 + k * 0.41) % 1
      const end = Math.round(total * mix(0.82, 1, odd))
      const strand = points.slice(0, end + 1).map((point, i): Vec3 => {
        const t = i / total
        const before = points[Math.max(0, i - 1)] ?? point
        const after = points[Math.min(total, i + 1)] ?? point
        const dx = after[0] - before[0]
        const dy = after[1] - before[1]
        const size = Math.hypot(dx, dy) || 1
        const off = side * wide * (0.62 + 0.75 * t ** 1.5 * mix(0.6, 1.5, odd))
        return [
          point[0] - (dy / size) * off,
          point[1] + (dx / size) * off,
          point[2],
        ]
      })
      mesh.ribbon(strand, {
        kind: KIND.hair,
        paint: odd > 0.5 ? PAINTS.milk : PAINTS.cream,
        light,
        seed: seed + k + 0.3,
        half: (t) =>
          wide * 0.42 * Math.min(1, 0.4 + t * 2) * (1 - t ** 2) ** 0.8 + 0.2,
      })
    }
  }

  /** Tips hang on springs, and the air holds them back. */
  private swing(
    points: readonly Vec3[],
    swing: Swing | undefined,
    { seconds, seed }: { seconds: number; seed: number }
  ) {
    const tip = points.at(-1)
    const [root] = points
    if (!(swing && tip && root)) return
    const long = Math.hypot(tip[0] - root[0], tip[1] - root[1])
    const [dx, dy] = pull(swing, tip, {
      seconds,
      stiff: 90,
      drag: 9,
      most: long * 0.55,
    })
    const flutter =
      Math.sin(this.clock * 1.9 + seed * 5) *
      long *
      0.022 *
      Math.min(1, seconds * 60)
    const total = points.length - 1
    for (const [i, point] of points.entries()) {
      const t = i / total
      const bend = t * t * (1.6 - 0.6 * t)
      point[0] +=
        dx * bend - ((tip[1] - root[1]) / (long || 1)) * flutter * bend
      point[1] +=
        dy * bend + ((tip[0] - root[0]) / (long || 1)) * flutter * bend
    }
  }

  private whisker(
    mesh: InkMesh,
    { spots, half, mid, tip, isHair }: (typeof this.whiskers)[number],
    light: number,
    seconds: number
  ) {
    const grown = isHair ? this.growth.mane : this.growth.whiskers
    if (grown <= 0.01) return
    const total = spots.length / 2
    const [rx, ry] = [spots[0] ?? 0, spots[1] ?? 0]
    const points = this.line.slice(0, total)
    for (const [i, point] of points.entries()) {
      this.put(
        rx + ((spots[i * 2] ?? 0) - rx) * grown,
        ry + ((spots[i * 2 + 1] ?? 0) - ry) * grown,
        'skull',
        point
      )
    }
    const root = points[0]
    const middle = points[Math.floor(total / 2)]
    const end = points.at(-1)
    if (!(root && middle && end)) return
    const long = Math.hypot(end[0] - root[0], end[1] - root[1])
    const a = pull(mid, middle, {
      seconds,
      stiff: 60,
      drag: 7,
      most: long * 0.3,
    })
    const b = pull(tip, end, { seconds, stiff: 26, drag: 5, most: long * 0.55 })
    const { clock, place } = this
    const still = Math.min(1, seconds * 60)
    for (const [i, point] of points.entries()) {
      const t = i / (total - 1)
      const first = 4 * t * (1 - t) * Math.min(1, t * 2)
      const last = t * t
      const float = Math.sin(clock * 1.3 - t * 5) * t * 9 * place.scale * still
      point[0] += a[0] * first + b[0] * last
      point[1] += a[1] * first + b[1] * last + float
    }
    const wide = half * place.scale * mix(0.7, 1, grown)
    mesh.ribbon(points, {
      kind: KIND.whisker,
      paint: PAINTS.cream,
      light,
      seed: half,
      half: (t) =>
        wide * (1 - t) ** 0.62 * (0.75 + 0.25 * Math.min(1, t * 8)) + 0.35,
    })
  }

  /** The smooth head of the fish, under everything the dragon adds to it. */
  private wedge(mesh: InkMesh, light: number) {
    const { place, growth } = this
    const { cos, sin, scale } = place
    const left = 1 - rise(0.55, 0.95, growth.skull)
    const outline = (from: number, to: number) => {
      const out: number[] = []
      const put = (share: number, v: number) => {
        const far = share * REACH * KOI_LENGTH * mix(0.7, 1, left)
        const high = (along(WEDGE, share) * v + along(DROOP, share)) * left
        const x = (far * AHEAD.x - high * AHEAD.y) * scale
        const y = (far * AHEAD.y + high * AHEAD.x) * scale
        out.push(place.x + x * cos - y * sin, place.y + x * sin + y * cos)
      }
      for (let i = 0; i <= 18; i++) put(i / 18, from)
      put(1.0, mix(from, to, 0.5))
      for (let i = 18; i >= 0; i--) put(i / 18, to)
      return Float32Array.from(out)
    }
    const all = outline(1, -1)
    const points: Vec3[] = []
    for (let i = 0; i < all.length; i += 2) {
      points.push([all[i] ?? 0, all[i + 1] ?? 0, place.z])
    }
    mesh.ribbon(points, {
      kind: KIND.line,
      paint: PAINTS.line,
      light: 1,
      seed: 0,
      half: () => 3 * scale,
    })
    mesh.shape(all, cutShape(all), {
      paint: PAINTS.cream,
      light,
      seed: 0.3,
      z: place.z,
    })
    const under = outline(-0.35, -1)
    mesh.shape(under, cutShape(under), {
      paint: PAINTS.sand,
      light,
      seed: 0.7,
      z: place.z,
    })
  }

  /** What only the koi has: the edge of the gill, a small mouth, a round eye. */
  private fish(mesh: InkMesh, light: number) {
    const { skull } = this.growth
    const { place } = this
    const left = 1 - rise(0.05, 0.75, skull)
    if (left <= 0.01) return
    const { cos, sin, scale } = place
    const spot = (far: number, high: number): Vec3 => {
      const x = (far * AHEAD.x - high * AHEAD.y) * scale
      const y = (far * AHEAD.y + high * AHEAD.x) * scale
      return [place.x + x * cos - y * sin, place.y + x * sin + y * cos, place.z]
    }
    const draw = (dots: readonly (readonly [number, number])[], wide: number) =>
      mesh.ribbon(
        dots.map(([far, high]) => spot(far, high)),
        {
          kind: KIND.line,
          paint: PAINTS.line,
          light,
          seed: 0,
          half: (t) =>
            (wide / 2) * scale * left * Math.min(1, 0.3 + 4 * t * (1 - t)),
        }
      )
    draw(KOI_GILL, 7)
    draw(KOI_MOUTH, 5)
    const eye = (size: number, paint: Paint, dx = 0, dy = 0) => {
      const dots = Array.from({ length: 14 }, (_, i): [number, number] => [
        104 + dx + Math.cos((i / 14) * 6.2832) * size,
        12 + dy + Math.sin((i / 14) * 6.2832) * size,
      ])
      const flat = Float32Array.from(
        dots.flatMap(([far, high]) => spot(far, high).slice(0, 2))
      )
      mesh.shape(flat, cutShape(flat), { paint, light, seed: 0, z: place.z })
    }
    eye(13 * left, PAINTS.sand)
    eye(10 * left, PAINTS.line)
    eye(2.6 * left, PAINTS.white, 3, 3)
  }
}

/** It turns over quickly, so it is never seen flat from above for long. */
const turnedOver = (lean: number) =>
  (lean / Math.hypot(lean, 0.2)) * Math.hypot(1, 0.2)

const blendPaint = (a: Paint, b: Paint, share: number): Paint => [
  mix(a[0], b[0], share),
  mix(a[1], b[1], share),
  mix(a[2], b[2], share),
]

/** Moves a tip on its spring. Returns how far it hangs from its place. */
function pull(
  swing: Swing,
  home: Vec3,
  {
    seconds,
    stiff,
    drag,
    most,
  }: { seconds: number; stiff: number; drag: number; most: number }
): readonly [number, number] {
  if (!swing.isSet || seconds <= 0) {
    swing.x = home[0]
    swing.y = home[1]
    swing.vx = 0
    swing.vy = 0
    swing.isSet = true
    return [0, 0]
  }
  const parts = Math.max(1, Math.ceil(seconds * 120))
  const step = seconds / parts
  for (let i = 0; i < parts; i++) {
    swing.vx += ((home[0] - swing.x) * stiff - swing.vx * drag) * step
    swing.vy += ((home[1] - swing.y) * stiff - swing.vy * drag) * step
    swing.x += swing.vx * step
    swing.y += swing.vy * step
  }
  const dx = swing.x - home[0]
  const dy = swing.y - home[1]
  const far = Math.hypot(dx, dy)
  if (far <= most) return [dx, dy]
  const by = most / far
  swing.x = home[0] + dx * by
  swing.y = home[1] + dy * by
  return [dx * by, dy * by]
}

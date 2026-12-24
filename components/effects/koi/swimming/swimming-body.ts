import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import type { Flow } from '@/components/effects/koi/water/river'
import { type TailBeat, TailRhythm } from './tail-rhythm'
import { type Mark, Trail } from './trail'

/** Found by search on the bench, against measured fish. See docs. */
export const TUNE = {
  flank: 0.15,
  chest: 0.25,
  fin: 14,
  along: 0.0011,
  swing: 0.078,
  front: 0.4,
  curve: 0.7,
  calm: 2,
  slow: 0.12,
  strength: 300_000,
  /** The settings were found for a fish this long. */
  length: 300,
}

/** Physics runs this often inside one step. */
const PARTS = 8

export interface Build {
  /** Nose to tail end, in pixels. */
  length: number
  /** Share of the length that is skull and cannot bend. */
  skull: number
  /** 0 koi, 1 dragon. */
  dragon: number
}

export interface Drive {
  beat: TailBeat
  /** Wanted bend at the neck, one over the radius in pixels. */
  bend: number
  roll: number
  depth: number
  /** Extra push from legs, pixels per second squared, along the body. */
  legs: number
  /** Fins held out to brake, 0 to 1. */
  brake: number
  /** Pectoral fins turning the body, pixels per second squared. */
  fins: number
  /** Strength of its muscles, 1 for an easy day. */
  might?: number
  /** The current at a spot. Still water when left out. */
  flowAt?: (x: number, y: number, flow: Flow) => void
}

export interface Link {
  x: number
  y: number
  vx: number
  vy: number
  /** Where it was at the start of a part step. */
  ox: number
  oy: number
  /** One over its mass. */
  light: number
  /** How hard the water resists it sideways and lengthways. */
  across: number
  alongside: number
  /** Bend it aims for now, as an angle, and how firmly. */
  goal: number
  firm: number
  tx: number
  ty: number
  /** The current around it. */
  flow: Flow
}

export interface Pull {
  x: number
  y: number
  fx: number
  fy: number
}

/**
 * A body in water. Muscles bend it, water resists, and where it goes comes
 * out of that. Nothing in here moves the body directly.
 */
export class SwimmingBody {
  readonly links: Link[]
  readonly rhythm: TailRhythm
  readonly trail = new Trail()
  build: Build
  /** Speed of the middle of the body, for measuring. */
  velocity = { x: 0, y: 0 }
  /** The same, seen from the water around it. */
  through = { x: 0, y: 0 }
  /** Forces of the water in the last step, for the bench. */
  pulls: Pull[]
  private wasBend = 0

  constructor(count: number, build: Build, phase: number) {
    this.build = build
    this.rhythm = new TailRhythm(count, phase)
    this.links = Array.from({ length: count }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ox: 0,
      oy: 0,
      light: 1,
      across: 0,
      alongside: 0,
      goal: 0,
      firm: 1,
      tx: 1,
      ty: 0,
      flow: { x: 0, y: 0 },
    }))
    this.pulls = this.links.map(() => ({ x: 0, y: 0, fx: 0, fy: 0 }))
    this.reshape(build)
  }

  get gap() {
    return this.build.length / (this.links.length - 1)
  }

  /** Mass, stiffness and water resistance for its present shape. */
  reshape(build: Build) {
    this.build = build
    const { links } = this
    const { dragon } = build
    const last = links.length - 1
    for (const [i, link] of links.entries()) {
      const share = i / last
      const slim = 1 - rise(0.45, 1, share)
      const heavy = mix(0.16 + 0.84 * slim, 0.3 + 0.7 * slim, dragon)
      link.light = 1 / heavy
      const fin = rise(0.86, 0.98, share)
      const chest = 1 - rise(0.15, 0.5, share)
      const small = TUNE.length / build.length
      link.across =
        ((TUNE.flank + TUNE.chest * chest) / heavy + fin * TUNE.fin) * small
      link.alongside = TUNE.along * small
      link.firm = mix(0.25 + 0.75 * slim, 0.45 + 0.55 * slim, dragon)
    }
  }

  /** Lays the body out straight behind its nose, already swimming. */
  place(x: number, y: number, heading: number, speed: number, mark: Mark) {
    const { gap } = this
    const cos = Math.cos(heading)
    const sin = Math.sin(heading)
    for (const [i, link] of this.links.entries()) {
      link.x = x - cos * gap * i
      link.y = y - sin * gap * i
      link.vx = cos * speed
      link.vy = sin * speed
      link.tx = cos
      link.ty = sin
    }
    this.velocity = { x: cos * speed, y: sin * speed }
    this.trail.fill({ ...mark, bend: 0 })
    this.wasBend = 0
  }

  /** Lies along a way it already has, nose first, swimming at a speed. */
  lay(way: readonly { x: number; y: number }[], speed: number) {
    const { gap, links } = this
    let k = 0
    let far = 0
    for (const [i, link] of links.entries()) {
      const want = i * gap
      for (;;) {
        const a = way[k]
        const b = way[k + 1]
        if (!(a && b)) break
        const long = Math.hypot(b.x - a.x, b.y - a.y) || 1e-6
        const t = (want - far) / long
        if (t <= 1 || k >= way.length - 2) {
          link.x = a.x + (b.x - a.x) * t
          link.y = a.y + (b.y - a.y) * t
          link.tx = (a.x - b.x) / long
          link.ty = (a.y - b.y) / long
          break
        }
        far += long
        k += 1
      }
      link.vx = link.tx * speed
      link.vy = link.ty * speed
    }
    const [nose] = links
    this.velocity = { x: nose?.vx ?? 0, y: nose?.vy ?? 0 }
    this.trail.fill({ bend: 0, roll: 0, depth: 0 })
    this.wasBend = 0
  }

  shift(dx: number, dy: number) {
    for (const link of this.links) {
      link.x += dx
      link.y += dy
    }
  }

  step(seconds: number, drive: Drive) {
    if (drive.flowAt) {
      for (const link of this.links) drive.flowAt(link.x, link.y, link.flow)
    }
    this.steer(seconds, drive)
    const part = seconds / PARTS
    for (const pull of this.pulls) {
      pull.fx = 0
      pull.fy = 0
    }
    for (let i = 0; i < PARTS; i++) {
      this.feelWater(part, drive)
      this.move(part)
      this.hold(part, i % 2 === 0, drive.might ?? 1)
      this.settle(part)
    }
    let vx = 0
    let vy = 0
    let wx = 0
    let wy = 0
    let mass = 0
    for (const { vx: x, vy: y, light, flow } of this.links) {
      vx += x / light
      vy += y / light
      wx += flow.x / light
      wy += flow.y / light
      mass += 1 / light
    }
    this.velocity = { x: vx / mass, y: vy / mass }
    this.through = { x: (vx - wx) / mass, y: (vy - wy) / mass }
  }

  /** Works out the bend each joint aims for: the beat, plus the turn. */
  private steer(seconds: number, { beat, bend, roll, depth }: Drive) {
    const { links, rhythm, trail, build, gap } = this
    rhythm.step(seconds, beat)
    const nose = links[0]
    if (!nose) return
    const forward =
      (nose.vx - nose.flow.x) * nose.tx + (nose.vy - nose.flow.y) * nose.ty
    const { length, dragon, skull } = build
    const slowest = mix(length * 1.15, 90, dragon)
    trail.add(Math.max(forward, slowest) * seconds, { bend, roll, depth })

    const wave = (2 * Math.PI * beat.waves) / length
    const swing = length * TUNE.swing
    const strongest = wave * wave * swing
    const last = links.length - 1
    for (const [i, link] of links.entries()) {
      const share = i / last
      const cell = rhythm.cells[i]
      if (!cell) continue
      const muscle = rise(skull * 0.8, skull + 0.06, share)
      const grows = mix(
        TUNE.front + (1 - TUNE.front) * share ** TUNE.curve,
        0.35 + 0.65 * rise(0.05, 0.4, share) + 0.25 * share ** 3,
        dragon
      )
      const { bend: turn } = trail.read(Math.max(0, share - skull) * length)
      link.goal =
        muscle *
        gap *
        (Math.sin(cell.phase) * cell.power * strongest * grows + turn)
    }
    this.wasBend = bend
  }

  get bend() {
    return this.wasBend
  }

  private feelWater(part: number, { legs, brake, fins }: Drive) {
    const { links, pulls } = this
    const calm = TUNE.calm
    const last = links.length - 1
    for (const [i, link] of links.entries()) {
      const near = links[Math.max(0, i - 1)] ?? link
      const far = links[Math.min(last, i + 1)] ?? link
      const dx = near.x - far.x
      const dy = near.y - far.y
      const size = Math.hypot(dx, dy) || 1
      const tx = dx / size
      const ty = dy / size
      link.tx = tx
      link.ty = ty
      const { flow } = link
      const wx = link.vx - flow.x
      const wy = link.vy - flow.y
      const forward = wx * tx + wy * ty
      const aside = wx * -ty + wy * tx
      const slowAside = 1 / (1 + part * (calm + link.across * Math.abs(aside)))
      const slowForward =
        1 /
        (1 +
          part * (TUNE.slow + brake * 2.4 + link.alongside * Math.abs(forward)))
      const push = legs * part
      const f = forward * slowForward + push
      const share = i / last
      const lever = leverAt(share)
      const a = aside * slowAside + fins * lever * part
      const nx = f * tx - a * ty + flow.x
      const ny = f * ty + a * tx + flow.y
      const pull = pulls[i]
      if (pull) {
        pull.x = link.x
        pull.y = link.y
        pull.fx += (nx - link.vx) / link.light / (part * PARTS)
        pull.fy += (ny - link.vy) / link.light / (part * PARTS)
      }
      link.vx = nx
      link.vy = ny
    }
  }

  private move(part: number) {
    for (const link of this.links) {
      link.ox = link.x
      link.oy = link.y
      link.x += link.vx * part
      link.y += link.vy * part
    }
  }

  /** Keeps the links together, and pulls each joint toward its bend. */
  private hold(part: number, fromHead: boolean, might: number) {
    const { links, gap } = this
    const strength = TUNE.strength * might * (gap * gap)
    const last = links.length - 1
    for (let step = 1; step < last; step++) {
      const i = fromHead ? step : last - step
      const a = links[i - 1]
      const b = links[i]
      const c = links[i + 1]
      if (a && b && c) flex(a, b, c, 1 / (strength * b.firm * part * part))
    }
    for (let round = 0; round < 3; round++) {
      for (let step = 0; step < last; step++) {
        const i = fromHead === (round % 2 === 0) ? step : last - 1 - step
        const a = links[i]
        const b = links[i + 1]
        if (a && b) join(a, b, gap)
      }
    }
  }

  private settle(part: number) {
    for (const link of this.links) {
      link.vx = (link.x - link.ox) / part
      link.vy = (link.y - link.oy) / part
    }
  }

  /** The body line at `far` pixels behind the nose. */
  at(far: number): { x: number; y: number } {
    const { links, gap } = this
    const place = clamp(far / gap, 0, links.length - 1.0001)
    const i = Math.floor(place)
    const t = place - i
    const b = links[i]
    const c = links[i + 1]
    if (!(b && c)) return { x: 0, y: 0 }
    const a = links[i - 1] ?? { x: 2 * b.x - c.x, y: 2 * b.y - c.y }
    const d = links[i + 2] ?? { x: 2 * c.x - b.x, y: 2 * c.y - b.y }
    return {
      x: through(a.x, b.x, c.x, d.x, t),
      y: through(a.y, b.y, c.y, d.y, t),
    }
  }
}

export function through(
  a: number,
  b: number,
  c: number,
  d: number,
  t: number
): number {
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  )
}

/** Pectoral fins push the chest one way and the hips the other. */
function leverAt(share: number): number {
  if (share < 0.3) return 1
  return share > 0.45 && share < 0.85 ? -0.75 : 0
}

/** One joint: turns the two sides toward the wanted angle. */
function flex(a: Link, b: Link, c: Link, give: number) {
  const ux = b.x - a.x
  const uy = b.y - a.y
  const vx = c.x - b.x
  const vy = c.y - b.y
  const uu = ux * ux + uy * uy || 1e-6
  const vv = vx * vx + vy * vy || 1e-6
  const angle = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const ax = -uy / uu
  const ay = ux / uu
  const cx = -vy / vv
  const cy = vx / vv
  const bx = -ax - cx
  const by = -ay - cy
  const weight =
    a.light * (ax * ax + ay * ay) +
    b.light * (bx * bx + by * by) +
    c.light * (cx * cx + cy * cy)
  const by_ = -(angle - b.goal) / (weight + give)
  a.x += ax * by_ * a.light
  a.y += ay * by_ * a.light
  b.x += bx * by_ * b.light
  b.y += by * by_ * b.light
  c.x += cx * by_ * c.light
  c.y += cy * by_ * c.light
}

function join(a: Link, b: Link, gap: number) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const far = Math.hypot(dx, dy) || 1e-6
  const fix = (far - gap) / far / (a.light + b.light)
  a.x += dx * fix * a.light
  a.y += dy * fix * a.light
  b.x -= dx * fix * b.light
  b.y -= dy * fix * b.light
}

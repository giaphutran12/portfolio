import { clamp, mix, rise, turnBetween } from '@/components/effects/koi/numbers'
import { drawFins } from './fins'
import { Head, type HeadGrowth, type HeadStance } from './head'
import { InkMesh, KIND, PAINTS } from './ink-mesh'
import {
  between,
  flattened,
  type Held,
  hingeFor,
  LEGS,
  Leg,
  type LegShape,
  limited,
  type Stance,
  seatOf,
} from './leg'
import { LegMesh } from './leg-mesh'
import { NAPE_IN, poseTrack } from './pose'
import { type Hold, LINKS, newHold, Rope } from './rope'
import type { Spot, Track } from './track'
import { across, add, from, spin, unit, type Vec3 } from './vectors'

/** Places on the drawn body next to which each leg grows. */
const SEATS: readonly (readonly [x: number, y: number])[] = [
  [1200, 1115],
  [1486, 680],
  [1905, 405],
  [2000, 728],
]
const DEGREE = Math.PI / 180
/** The same for the koi, see `NAPE_IN`. */
const KOI_NAPE = 58

/** Fins of the koi: where, which flank (2 is the back), how long, how swept. */
const KOI_FINS: readonly (readonly [number, number, number, number])[] = [
  [0.25, 1, 120, 0.85],
  [0.27, -1, 84, 0.7],
  [0.58, 1, 62, 0.7],
  ...Array.from({ length: 11 }, (_, i): [number, number, number, number] => [
    0.29 + i * 0.029,
    2,
    [44, 66, 76, 78, 75, 70, 64, 57, 50, 43, 34][i] ?? 40,
    0.6,
  ]),
]

/**
 * In the air the legs lie back along the body, loosely bent. That way they are
 * seen at their full length from every side, whatever way the body rolls.
 */
const FRONT_AIR: Stance = limited({
  thigh: unit([0.7, -0.56, 0.44]),
  hinge: [0, 0, -1],
  knee: 48,
  ankle: -34,
})
const HIND_AIR: Stance = limited({
  thigh: unit([0.42, -0.62, 0.56]),
  hinge: [0, 0, 1],
  knee: 52,
  ankle: -44,
})
/** A foot keeps this far from the skin, in pixels of the drawing. */
const CLEAR = 26

export interface LegLook {
  grown: number
  claws: number
  /** 0 as in the drawing, 1 as in flight. */
  loose: number
}

/** Everything about the creature in one moment, but its line. */
export interface Look {
  growth: HeadGrowth
  stance: HeadStance
  legs: readonly LegLook[]
  fin: number
  /** 0 the fan of a koi, 1 a whip. */
  tail: number
  /** 0 the paired fins of a koi are open, 1 they are gone. */
  paired: number
  /** Length of the grown body in pixels of the drawing. */
  length: number
  /** From the fish to the full size, 0 to 1. */
  size: number
  /** How strongly the legs row and the fins ripple. */
  pace: number
}

const NO_LEG: LegLook = { grown: 0, claws: 0, loose: 0 }

const air = (isHind: boolean) => (isHind ? HIND_AIR : FRONT_AIR)

/** The one creature: a rope, and what grows on it. */
export class Dragon {
  readonly rope = new Rope()
  readonly legs: readonly Leg[]
  readonly mesh = new LegMesh()
  readonly fins = new InkMesh(9000)
  readonly ink = new InkMesh(32_000)
  readonly head = new Head()
  /** Length of the finished body, and how far along it each leg sits. */
  readonly full: number
  readonly seats: readonly number[]
  readonly pose: Track
  shapes: LegShape[] = []
  private hold = newHold()
  /** Seconds it has lived. */
  clock = 0
  private stroke = 0

  constructor() {
    this.pose = poseTrack()
    this.full = this.pose.length
    this.seats = SEATS.map(([x, y]) => this.pose.nearest(x, y))
    const { rope, full, pose } = this
    const spot: Spot = { x: 0, y: 0, z: 0, half: 0, roll: 0, light: 0 }
    for (let i = 0; i < LINKS; i++) {
      pose.read((i / (LINKS - 1)) * full, spot)
      rope.x[i] = spot.x
      rope.y[i] = spot.y
      rope.z[i] = spot.z
      rope.half[i] = spot.half
      rope.roll[i] = spot.roll
      rope.light[i] = spot.light
    }
    rope.finish()
    this.legs = LEGS.map((plan, i) => {
      const share = (this.seats[i] ?? 0) / full
      return new Leg(plan, rope.hold(share, newHold()))
    })
  }

  /** Call when the rope has its new line. Builds everything that hangs on it. */
  dress(look: Look, seconds: number) {
    const { rope, mesh, fins, ink, head, hold } = this
    this.clock += seconds
    this.stroke += seconds * mix(0.9, 3.4, clamp(look.pace))
    rope.finish()
    mesh.clear()
    fins.clear()
    ink.clear()
    drawFins(fins, rope, { grown: look.fin, sway: this.stroke * 1.2 })
    this.shapes = []
    for (const [i, leg] of this.legs.entries()) {
      const { claws, loose, grown: own } = look.legs[i] ?? NO_LEG
      const share = (this.seats[i] ?? 0) / Math.max(1, look.length)
      if (share > 0.985) continue
      const grown = own * (1 - this.lostAt(share))
      if (grown <= 0.001) continue
      const at = rope.hold(share, hold)
      const stance = flattened(
        this.stanceOf(leg, i, loose, look.pace),
        seatOf(at, leg.plan.flank),
        loose
      )
      const how = {
        grown,
        claws,
        grip: loose * (0.35 + 0.35 * Math.sin(this.stroke + i * 1.9)),
        scale: this.scaleAt(leg, at),
        loose,
      }
      const shape = leg.place(at, stance, how)
      if (loose > 0) this.keepOff(leg, shape, { at, stance, how, share })
      mesh.add(shape, leg.plan.isHind, i * 3.1 + 1)
      this.shapes.push(shape)
    }
    this.drawKoiFins(look)
    const nape = mix(KOI_NAPE, NAPE_IN, look.size) / Math.max(1, look.length)
    if (this.lostAt(nape) < 0.6) {
      head.draw(ink, rope.hold(nape, hold), seconds, look)
    }
  }

  private lostAt(share: number) {
    return this.rope.lost[Math.round(clamp(share) * (LINKS - 1))] ?? 0
  }

  /** A foot that would touch the body, any part of it, is turned away. */
  private keepOff(
    leg: Leg,
    shape: LegShape,
    {
      at,
      stance,
      how,
      share,
    }: {
      at: Hold
      stance: Stance
      how: Held
      share: number
    }
  ) {
    const seat = seatOf(at, leg.plan.flank)
    let { thigh } = stance
    for (let round = 0; round < 5; round++) {
      const { gap, way } = this.gapAt(shape, share)
      const need = CLEAR - gap / how.scale
      if (need <= 0) return
      thigh = unit(add(thigh, from(seat, way), clamp(need / 170, 0, 0.6)))
      leg.place(
        at,
        {
          ...stance,
          thigh,
          hinge: hingeFor(stance.hinge, thigh, from(seat, [0, 0, 1])),
        },
        how
      )
    }
  }

  /**
   * How far the ankle and the foot are from the nearest skin, and the way that
   * leads away from it. Below 0 they are inside the body.
   */
  gapAt(shape: LegShape, share: number): { gap: number; way: Vec3 } {
    const { x, y, z, half } = this.rope
    let gap = Number.POSITIVE_INFINITY
    let way: Vec3 = [0, 0, 1]
    const pads = shape.toes.map(({ pad }) => pad)
    for (const [px, py, pz] of [shape.ankle, shape.palm, ...pads]) {
      for (let i = 0; i < LINKS; i += 4) {
        const dx = px - (x[i] ?? 0)
        const dy = py - (y[i] ?? 0)
        const dz = pz - (z[i] ?? 0)
        const far = Math.sqrt(dx * dx + dy * dy + dz * dz)
        const here = far - (half[i] ?? 0)
        if (here >= gap) continue
        gap = here
        const isNear = Math.abs(i / (LINKS - 1) - share) < 0.12
        way = unit([dx, dy, isNear ? dz : dz * 3])
      }
    }
    return { gap, way }
  }

  /** A leg keeps its length and only looks smaller where the body does. */
  private scaleAt(leg: Leg, hold: Hold) {
    return hold.half / Math.max(1, leg.home)
  }

  private stanceOf(leg: Leg, i: number, loose: number, pace: number): Stance {
    const { isHind } = leg.plan
    const held = between(leg.drawn, air(isHind), loose, isHind ? 0.55 : 0.2)
    const beat = this.stroke + (i % 2) * Math.PI + (i > 1 ? 1.3 : 0)
    const row = loose * mix(0.4, 1, clamp(pace))
    const thigh = spin(
      held.thigh,
      held.hinge,
      Math.sin(beat) * 13 * row * DEGREE
    )
    return {
      thigh,
      hinge: across(held.hinge, thigh),
      knee: held.knee + Math.sin(beat + 0.9) * (3 + 11 * row) * row,
      ankle: held.ankle + Math.sin(beat + 1.8) * 9 * row,
    }
  }

  /** Tail fan and side fins of the koi. They fold away as the dragon grows. */
  private drawKoiFins({ tail, paired }: Look) {
    const { rope, fins, hold, clock } = this
    const fan = 1 - tail
    const wave = Math.sin(clock * 5.2) * 0.22
    if (fan > 0.01) {
      rope.hold(1, hold)
      const angle = Math.atan2(hold.back[1], hold.back[0])
      const before = rope.hold(0.93, newHold())
      const bend = clamp(
        turnBetween(Math.atan2(before.back[1], before.back[0]), angle),
        -0.35,
        0.35
      )
      for (let ray = 0; ray < 9; ray++) {
        const side = ray / 4 - 1
        const long = 150 * fan * mix(0.72, 1.12, Math.abs(side))
        const points = Array.from({ length: 9 }, (_, i): Vec3 => {
          const t = i / 8
          const turn =
            angle + side * 0.52 * (0.4 + 0.6 * t) + (bend * 1.6 + wave) * t
          return [
            hold.at[0] + Math.cos(turn) * long * t - hold.back[0] * 8,
            hold.at[1] + Math.sin(turn) * long * t - hold.back[1] * 8,
            hold.at[2] - 2 + ray * 0.2,
          ]
        })
        fins.ribbon(points, {
          kind: KIND.veil,
          paint: ray % 3 === 1 ? PAINTS.milk : PAINTS.cream,
          light: hold.light,
          seed: ray * 0.7,
          half: (t) => fan * mix(9, 20, t),
        })
      }
    }
    const open = 1 - paired
    if (open <= 0.01) return
    for (const [share, side, size, lean] of KOI_FINS) {
      rope.hold(share, hold)
      const isBack = side === 2
      const low = isBack ? 1 : -1
      const { at, up, back, half } = hold
      for (let ray = 0; ray < (isBack ? 1 : 5); ray++) {
        const spread = isBack ? 0.55 : ray * 0.2 + wave * side * 0.5
        const long = size * open * (1 - Math.abs(ray - 1.5) * 0.09)
        const points = Array.from({ length: 7 }, (_, i): Vec3 => {
          const t = i / 6
          const out =
            half * (isBack ? 0.86 : 0.5) + long * t * mix(0.8, 0.35, spread)
          const along = long * t * (lean * t + spread)
          return [
            at[0] + up[0] * out * low + back[0] * along,
            at[1] + up[1] * out * low + back[1] * along,
            at[2] + (isBack || side === 1 ? half + 4 : -half),
          ]
        })
        fins.ribbon(points, {
          kind: KIND.veil,
          paint: ray % 2 ? PAINTS.milk : PAINTS.cream,
          light: hold.light * (side === -1 ? 0.7 : 1),
          seed: ray + share * 9,
          half: (t) => open * (isBack ? mix(13, 9, t) : mix(6, 14, t)),
        })
      }
    }
  }

  drawn() {
    return {
      rope: this.rope,
      legs: this.mesh,
      fins: this.fins,
      head: this.ink,
    }
  }
}

/** Half the width of a koi along its body, for the longest half of 1. */
const KOI: readonly number[] = [
  0.66, 0.9, 1, 1, 0.97, 0.9, 0.79, 0.65, 0.5, 0.36, 0.26, 0.13,
]
/** The same for the dragon, without the narrowing by distance. */
const LONG: readonly number[] = [
  0.44, 0.74, 0.96, 1.06, 1.04, 1, 0.99, 0.98, 0.96, 0.93, 0.9, 0.86, 0.81,
  0.74, 0.65, 0.54, 0.42, 0.29, 0.17, 0.08, 0.01,
]
const read = (table: readonly number[], share: number) => {
  const place = clamp(share) * (table.length - 1)
  const i = Math.min(table.length - 2, Math.floor(place))
  return mix(table[i] ?? 0, table[i + 1] ?? 0, place - i)
}
export const koiHalf = (share: number) => 78 * read(KOI, share)
export const longHalf = (share: number) => 150 * read(LONG, share)

/** Thins a body that ends sooner than the finished one. */
export const tapered = (share: number, done: number) =>
  mix(rise(0, 0.62, 1 - share) ** 0.7, 1, rise(0.8, 1, done))

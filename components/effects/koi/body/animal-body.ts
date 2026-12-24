import {
  dot,
  type Frame,
  frameOf,
  plus,
  turned,
  unit,
} from '@/components/effects/koi/shared/frame'
import {
  chance,
  clamp,
  mix,
  type Point,
} from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import {
  add,
  from,
  spin,
  unit as unitWay,
  type Vec3,
} from '@/components/effects/koi/shared/vectors'
import { FREE_SEATS, type Growth, girthAt, KOI, seatAt } from './growth'
import {
  between,
  flattened,
  type Hold,
  hingeFor,
  type Leg,
  type LegShape,
  type Stance,
  seatOf,
} from './leg'
import { Strand } from './strand'
import {
  beardOf,
  finsOf,
  type Growing,
  LIP,
  maneOf,
  type Place,
  type StrandGroup,
  tailOf,
  WHISKER_WAYS,
  whiskersOf,
} from './strand-plans'
import { WindField } from './wind'

/** Places along the body that are written down for the painter. */
export const SPINE_POINTS = 160
export const KNOTS = 25
const NOSE_IN = 0.16

/** One sample of the body line, from the head to the tail. */
export interface SpinePoint {
  x: number
  y: number
  z: number
  roll: number
  /** 0 painted, 1 lost. */
  faded: number
  /** Size by distance from the eye, 1 is near. */
  perspective: number
  /** How much it is filled out against that, 1 is not at all. */
  heft: number
}

export interface Bearing {
  /** Which way the face looks, on the page. */
  heading: number
  /** Up or down, toward the eye or away from it. */
  lift: number
  jaw: number
  /** 0 fins shut in a sprint, 1 wide open in a glide. */
  spread: number
  /** Turning, so one fin can brake: -1 to 1. */
  steer: number
  /** How hard the legs row. */
  pace: number
  /** 0 at rest, 1 at full speed. */
  rush: number
  /** How fast the water falls past it, in half widths a second. */
  flow?: number
  /** How much of the wind reaches it, 0 to 1. None in the water. */
  wind?: number
  /** Legs laid back along the body in a dive, 0 to 1. */
  tuck?: number
  /** The head turned away from the neck, in radians: to the side, and up. */
  look?: { yaw: number; nod: number; size?: number }
}

interface Rooted {
  group: StrandGroup
  strands: Strand[]
  row: number
}

export interface HeadPose {
  frame: Frame
  /** 0 shut, 1 as wide as it was modelled. */
  jaw: number
  late: Vec
  /** How far it is lifted and turned against the neck, in radians. */
  nod: number
  yaw: number
}

/** Numbers for the soft parts, written into a sheet. */
export interface Rows {
  data: Float32Array
  width: number
}

const AMOUNT: Record<Growing, (growth: Growth) => number> = {
  mane: ({ mane }) => mane,
  whiskers: ({ whiskers }) => mix(0.2, 1, whiskers),
  fins: ({ fins }) => fins,
  tail: ({ tail }) => tail,
}

/** The jaw turns here, in units of the head. It is modelled wide open. */
export const HINGE = [0.63, -0.92] as const
export const JAW_SHUTS = 0.56
/** What a full wind does to the short hair of the head and of the body. */
const HEAD_BLOWS = 0.32
const FUR_BLOWS = 0.75

/** Food on its way down: where on the body, and how big, both 0 to 1. */
export interface Lump {
  at: number
  big: number
}

/** A lump in the throat: how far it bulges, and over what share of the body. */
const LUMP = { high: 0.62, long: 0.017 } as const

/** The thin end of the tail begins here. */
const TIP = 0.7
/** It bends so far, in radians, over so many samples. */
const TIP_BENDS = 0.5
const TIP_REACH = 2
const TIP_ROUNDS = 80

/** The mane bends here, in units of the head. */
const MANE_TURN = [-0.3, -0.35] as const
const DEGREE = Math.PI / 180
/** The dragon's head against its body, 1 as it was baked. */
const HEAD_SIZE = 1.04

/** Legs in flight lie back along the body, loosely bent. */
const AIR = {
  front: { thigh: [0.66, -0.6, 0.44], knee: 52 },
  hind: { thigh: [0.5, -0.66, 0.52], knee: 56 },
} as const satisfies Record<string, { thigh: Vec3; knee: number }>
/** In a dive they lie back almost straight. */
const TUCKED = { thigh: [0.94, -0.26, 0.22], knee: 20 } as const satisfies {
  thigh: Vec3
  knee: number
}
/** A foot keeps this far from the skin, in half widths of the body. */
const CLEAR = 0.22
/** The second leg of a pair follows the first so closely, in radians. */
const PAIR = 0.3
/** Farthest a leg in the air is turned away from the body in one tick. */
const DODGE = 0.03

const mixed = (a: Vec, b: Vec, t: number): Vec => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

/** A smooth way from b to c that also respects its neighbours. */
function curve(a: number, b: number, c: number, d: number, t: number) {
  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t * t +
      (3 * b - a - 3 * c + d) * t * t * t)
  )
}

/** Everything on a creature that is not its swimming line. */
export class AnimalBody {
  readonly seed: number
  /** Own size, 1 for the leader. */
  readonly size: number
  /** How far away it is: 1 close. */
  scale = 1
  /** How much thicker it is than it was drawn, no longer for that. */
  thickness = 1
  growth: Growth = KOI
  readonly spine: SpinePoint[]
  /** Sideways lean of the short hair along the body, and its speed. */
  private lean: { at: number; pace: number; x: number; y: number }[]
  private rooted: Rooted[]
  /** Empty for the small koi, which never change. */
  readonly legs: readonly Leg[]
  /** Where on the grown body each leg sits. */
  readonly seats: readonly number[]
  shapes: LegShape[] = []
  head: HeadPose
  /** The wind around the dragon. The small koi have none. */
  readonly windField = new WindField()
  /** What blows over all of it, for the hair of the body. */
  private readonly blown: Point = { x: 0, y: 0 }
  readonly breeze: Point = { x: 0, y: 0 }
  private lateHead = { x: 0, y: 0, px: 0, py: 0 }
  clock = 0
  stroke = 0
  private isFresh = true
  strandCount = 0

  constructor(
    seed: number,
    size: number,
    { legs, seats }: { legs: readonly Leg[]; seats: readonly number[] } = {
      legs: [],
      seats: [],
    }
  ) {
    this.seed = seed
    this.size = size
    this.legs = legs
    this.seats = seats
    this.spine = Array.from({ length: SPINE_POINTS }, () => ({
      x: 0,
      y: 0,
      z: 0,
      roll: 0,
      faded: 0,
      perspective: 1,
      heft: 1,
    }))
    this.lean = this.spine.map(() => ({ at: 0, pace: 0, x: 0, y: 0 }))
    const groups: StrandGroup[] = [...finsOf(), tailOf(), ...whiskersOf()]
    if (this.canGrow) groups.push(...maneOf(seed), ...beardOf(seed))
    this.rooted = groups.map((group, at) => {
      const row = this.strandCount
      this.strandCount += group.plans.length
      return {
        group,
        row,
        strands: group.plans.map(
          (plan, i) => new Strand(plan, chance(seed + at * 7 + i) * 6.28)
        ),
      }
    })
    this.head = {
      frame: frameOf([0, 0, 0], [1, 0, 0], 0, 60 * size),
      jaw: 0,
      late: [0, 0, 0],
      nod: 0,
      yaw: 0,
    }
  }

  get canGrow() {
    return this.legs.length > 0
  }

  /** Something swallowed, on its way down: a share of the body, and 0 to 1. */
  lump: Lump | null = null

  private swelling(share: number): number {
    const { lump } = this
    if (!lump) return 1
    return (
      1 +
      LUMP.high * lump.big * Math.exp(-(((share - lump.at) / LUMP.long) ** 2))
    )
  }

  /** Pixels in one unit of the body, near the eye. */
  get unit() {
    return this.growth.unit * this.size * this.scale
  }

  /** Length of the body behind the head, in pixels near the eye. */
  get length() {
    return this.growth.length * this.unit
  }

  /** Half the width of the body at a share of its length, in pixels. */
  halfAt(share: number): number {
    const [wide] = girthAt(this.growth.girth, share)
    return wide * this.unit * this.bulkAt(share)
  }

  private bulkOf(spot?: SpinePoint): number {
    return this.thickness * (spot ? spot.perspective * spot.heft : 1)
  }

  /** How big it looks there, by distance and by how it is filled out. */
  private bulkAt(share: number): number {
    const place = clamp(share) * (SPINE_POINTS - 1)
    const i = Math.min(SPINE_POINTS - 2, Math.floor(place))
    return mix(
      this.bulkOf(this.spine[i]),
      this.bulkOf(this.spine[i + 1]),
      place - i
    )
  }

  frameAt(share: number): Frame {
    const { spine } = this
    const place = clamp(share) * (SPINE_POINTS - 1)
    const i = Math.min(SPINE_POINTS - 2, Math.floor(place))
    const t = place - i
    const a = spine[i]
    const b = spine[i + 1]
    const near = spine[Math.max(0, i - 1)]
    const far = spine[Math.min(SPINE_POINTS - 1, i + 2)]
    if (!(a && b && near && far)) return this.head.frame
    return frameOf(
      [mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t)],
      [mix(near.x - b.x, a.x - far.x, t), mix(near.y - b.y, a.y - far.y, t), 0],
      mix(a.roll, b.roll, t),
      this.unit * mix(this.bulkOf(a), this.bulkOf(b), t)
    )
  }

  private placeOf(place: Place): Frame {
    const { head, growth } = this
    if (place === 'head') return head.frame
    if (place === 'mane') {
      const { frame: own, nod } = head
      const back = turned(own, 'side', -nod * 1.1)
      const [px, py] = MANE_TURN
      const at = plus(
        plus(own.at, own.ahead, px * own.unit),
        own.up,
        py * own.unit
      )
      return {
        ...back,
        at: plus(plus(at, back.ahead, -px * own.unit), back.up, -py * own.unit),
      }
    }
    if (place === 'tail') return this.frameAt(1)
    if (typeof place === 'number') return this.frameAt(place)
    if (place !== 'jaw') return this.frameAt(this.seatOf(place.leg))
    const [hx, hy] = HINGE
    const shut = (1 - head.jaw) * JAW_SHUTS * growth.skull
    const cos = Math.cos(shut)
    const sin = Math.sin(shut)
    const moved: Vec = [hx - hx * cos + hy * sin, hy - hx * sin - hy * cos, 0]
    const { frame } = head
    const at = plus(
      plus(frame.at, frame.ahead, moved[0] * frame.unit),
      frame.up,
      moved[1] * frame.unit
    )
    return { ...turned(frame, 'side', shut), at }
  }

  /** A share of the body: a fin of the koi, a leg of the dragon. */
  seatOf(leg: number): number {
    const { girth, legs } = this.growth
    const posed = this.seats[leg] ?? 0.05
    const free = FREE_SEATS[leg] ?? posed
    return seatAt(leg, mix(posed, free, legs[leg]?.loose ?? 1), girth)
  }

  /** Follows the line it was given: head, legs, fins and hair, in that order. */
  follow(seconds: number, bearing: Bearing) {
    const { spine, growth, head } = this
    this.clock += seconds
    this.stroke += seconds * mix(1, 3.4, clamp(bearing.pace))
    const neck = spine[0]
    if (!neck) return
    const base = frameOf(
      [neck.x, neck.y, neck.z],
      [Math.cos(bearing.heading), Math.sin(bearing.heading), bearing.lift],
      neck.roll,
      this.unit * this.bulkOf(neck)
    )
    const { yaw = 0, nod = 0, size = HEAD_SIZE } = bearing.look ?? {}
    head.frame = turned(turned(base, 'up', yaw), 'side', nod)
    head.frame.unit *= mix(1, size, growth.skull) * growth.head
    head.nod = nod
    head.yaw = yaw
    head.jaw = bearing.jaw
    const wind = this.canGrow ? (bearing.wind ?? 0) : 0
    this.stirAir(seconds, wind)
    this.dragHair(seconds, wind)
    this.bendFur(seconds, wind)
    this.aimFins(bearing)
    this.moveLegs(clamp(bearing.pace), clamp(bearing.tuck ?? 0))

    for (const { group, strands } of this.rooted) {
      const amount = AMOUNT[group.grows](growth)
      if (amount <= 0.01) {
        for (const strand of strands) strand.isFresh = true
        continue
      }
      const frame = this.placeOf(group.place)
      for (const strand of strands) {
        strand.step(frame, seconds, {
          growth: amount,
          clock: this.clock,
          rush: bearing.rush,
          flow: (bearing.flow ?? 0) * this.unit,
          air: this.windField,
          wind,
        })
      }
    }
    this.isFresh = false
  }

  /**
   * The thin end follows whatever the body does, a hard flick as well. Where it
   * would fold, it is drawn straighter, more the sharper it is. `share` is how
   * much it flies: in the coil the tail may curl as it likes.
   */
  easeTip(share: number) {
    const { spine } = this
    const bends = mix(Math.PI, TIP_BENDS, Math.sqrt(share))
    for (let round = 0; round < TIP_ROUNDS; round++) {
      let isRound = true
      for (
        let i = Math.floor(SPINE_POINTS * TIP);
        i < SPINE_POINTS - TIP_REACH;
        i++
      ) {
        const a = spine[i - TIP_REACH]
        const b = spine[i]
        const c = spine[i + TIP_REACH]
        if (!(a && b && c)) continue
        const first: Vec = [b.x - a.x, b.y - a.y, b.z - a.z]
        const next: Vec = [c.x - b.x, c.y - b.y, c.z - b.z]
        const long = Math.hypot(...first) * Math.hypot(...next) || 1
        const turn = Math.acos(clamp(dot(first, next) / long, -1, 1))
        const by = clamp(turn / bends - 1) * 0.5
        if (by <= 0) continue
        isRound = false
        b.x = mix(b.x, (a.x + c.x) / 2, by)
        b.y = mix(b.y, (a.y + c.y) / 2, by)
        b.z = mix(b.z, (a.z + c.z) / 2, by)
      }
      if (isRound) return
    }
  }

  /** The air moves on, around the body, and with it. */
  private stirAir(seconds: number, wind: number) {
    const { windField, spine, breeze, blown } = this
    breeze.x = 0
    breeze.y = 0
    if (wind <= 0) return
    const bodies = spine.map(({ x, y }, i) => ({
      x,
      y,
      solid: clamp(
        (this.halfAt(i / (SPINE_POINTS - 1)) * 1.6) / windField.grain
      ),
    }))
    windField.step(seconds, bodies)
    for (const { x, y } of spine) {
      windField.at(x, y, blown)
      breeze.x += (blown.x * wind) / spine.length
      breeze.y += (blown.y * wind) / spine.length
    }
  }

  /** The short strokes on the head trail behind it like a flag. */
  private dragHair(seconds: number, wind: number) {
    const { head, lateHead } = this
    const [x, y] = head.frame.at
    if (this.isFresh) {
      lateHead.x = lateHead.px = x
      lateHead.y = lateHead.py = y
    }
    const pull = 1 - Math.exp(-seconds * 7)
    lateHead.x += (x - lateHead.x) * pull
    lateHead.y += (y - lateHead.y) * pull
    const reach = this.unit * 2.6
    const blown = this.windField.at(x, y, this.blown)
    head.late = [
      clamp((lateHead.x - x) / reach + blown.x * wind * HEAD_BLOWS, -0.6, 0.6),
      clamp((lateHead.y - y) / reach + blown.y * wind * HEAD_BLOWS, -0.6, 0.6),
      0,
    ]
  }

  private bendFur(seconds: number, wind: number) {
    const { spine, lean, windField, blown } = this
    for (const [i, hair] of lean.entries()) {
      const spot = spine[i]
      const next = spine[Math.min(SPINE_POINTS - 1, i + 1)]
      const last = spine[Math.max(0, i - 1)]
      if (!(spot && next && last)) continue
      if (this.isFresh) {
        hair.x = spot.x
        hair.y = spot.y
      }
      const dx = last.x - next.x
      const dy = last.y - next.y
      const size = Math.hypot(dx, dy) || 1
      const aside =
        ((spot.x - hair.x) * -dy + (spot.y - hair.y) * dx) /
        size /
        Math.max(seconds, 1e-3)
      hair.x = spot.x
      hair.y = spot.y
      windField.at(spot.x, spot.y, blown)
      const across = ((blown.y * dx - blown.x * dy) / size) * wind
      const wanted = clamp(-aside / 260 + across * FUR_BLOWS, -0.9, 0.9)
      hair.pace += ((wanted - hair.at) * 130 - hair.pace * 9) * seconds
      hair.at = clamp(hair.at + hair.pace * seconds, -1.2, 1.2)
    }
  }

  // ------------------------------------------------------------------- legs

  holdAt(share: number): Hold {
    const { at, ahead, up, side } = this.frameAt(share)
    return {
      at: [...at],
      back: [-ahead[0], -ahead[1], -ahead[2]],
      up: [...up],
      side: [...side],
      half: this.halfAt(share),
    }
  }

  /**
   * All four legs are of one size, whatever the body is where they grow: it is
   * thinner and farther from the eye behind. Half a body's width, in pixels.
   */
  private get legWidth(): number {
    return Math.sqrt(this.halfAt(this.seatOf(0)) * this.halfAt(this.seatOf(2)))
  }

  private moveLegs(pace: number, tuck: number) {
    const { legs, growth } = this
    this.shapes = []
    const common = this.legWidth
    for (const [i, leg] of legs.entries()) {
      const { grown, claws, loose } = growth.legs[i] ?? KOI_LEG
      if (grown <= 0.001) continue
      const share = this.seatOf(i)
      const hold = this.holdAt(share)
      const seat = seatOf(hold, leg.plan.flank)
      const stance = flattened(this.stanceOf(i, loose, pace, tuck), seat, loose)
      const held = {
        grown,
        claws,
        loose,
        grip: loose * (0.3 + 0.3 * Math.sin(this.stroke + i * 1.9)),
        scale: mix(hold.half, common, clamp(loose)) / leg.home,
      }
      const shape = leg.place(hold, stance, held)
      if (loose > 0) this.keepOff(i, { hold, stance, held, share })
      this.shapes.push(shape)
    }
  }

  private stanceOf(
    i: number,
    loose: number,
    pace: number,
    tuck: number
  ): Stance {
    const leg = this.legs[i] as Leg
    const { isHind } = leg.plan
    const { thigh: way, knee } = isHind ? AIR.hind : AIR.front
    const air: Stance = {
      thigh: unitWay([
        mix(way[0], TUCKED.thigh[0], tuck),
        mix(way[1], TUCKED.thigh[1], tuck),
        mix(way[2], TUCKED.thigh[2], tuck),
      ]),
      hinge: [0, 0, leg.drawn.hinge[2] < 0 ? -1 : 1],
      knee: mix(knee, TUCKED.knee, tuck),
      foot: leg.ease,
    }
    const held = between(leg.drawn, air, loose, isHind ? 0.55 : 0.2)
    /** The two of a pair row together, like the feet of a landing bird. */
    const beat = this.stroke + (i % 2) * PAIR + (i > 1 ? 1.3 : 0)
    const row = loose * mix(0.45, 1, pace) * mix(1, 0.4, tuck)
    const thigh = spin(
      held.thigh,
      held.hinge,
      Math.sin(beat) * 12 * row * DEGREE
    )
    return {
      ...held,
      thigh,
      hinge: hingeFor(held.hinge, thigh),
      knee: held.knee + Math.sin(beat + 0.9) * (3 + 11 * row) * row,
    }
  }

  /** How far each leg is turned away from the body right now. */
  private readonly dodges: Vec3[] = []

  /** A foot that would touch the body, any part of it, is turned away. */
  private keepOff(
    i: number,
    {
      hold,
      stance,
      held,
      share,
    }: {
      hold: Hold
      stance: Stance
      held: Parameters<Leg['place']>[2]
      share: number
    }
  ) {
    const leg = this.legs[i] as Leg
    const seat = seatOf(hold, leg.plan.flank)
    const put = (thigh: Vec3) =>
      leg.place(
        hold,
        { ...stance, thigh, hinge: hingeFor(stance.hinge, thigh) },
        held
      )
    let { thigh } = stance
    for (let round = 0; round < 5; round++) {
      const { gap, way } = this.gapAt(leg.shape, share)
      const need = CLEAR * held.grown - gap / hold.half
      if (need <= 0) break
      thigh = unitWay(add(thigh, from(seat, way), clamp(need * 0.7, 0, 0.6)))
      put(thigh)
    }
    const wanted = add(thigh, stance.thigh, -1)
    if (held.loose < 1) {
      this.dodges[i] = wanted
      return
    }
    /** The nearest skin can change from one tick to the next. The leg cannot. */
    const last = this.dodges[i] ?? wanted
    const change = add(wanted, last, -1)
    const far = Math.hypot(...change)
    if (far <= DODGE) {
      this.dodges[i] = wanted
      return
    }
    const now = add(last, change, DODGE / far)
    this.dodges[i] = now
    put(unitWay(add(stance.thigh, now)))
  }

  /**
   * How far the ankle and the foot are from the nearest skin, and the way that
   * leads away from it. Below 0 they are inside the body.
   */
  gapAt(shape: LegShape, share: number): { gap: number; way: Vec3 } {
    const { spine } = this
    let gap = Number.POSITIVE_INFINITY
    let way: Vec3 = [0, 0, 1]
    const spots = [
      shape.ankle,
      shape.palm,
      ...shape.toes.map(({ knuckle }) => knuckle),
    ]
    for (let i = 0; i < SPINE_POINTS; i += 2) {
      const at = spine[i]
      if (!at) continue
      const half = this.halves[i] ?? 0
      for (const [px, py, pz] of spots) {
        const dx = px - at.x
        const dy = py - at.y
        const dz = pz - at.z
        const here = Math.sqrt(dx * dx + dy * dy + dz * dz) - half
        if (here >= gap) continue
        gap = here
        const isNear = Math.abs(i / (SPINE_POINTS - 1) - share) < 0.12
        way = unitWay([dx, dy, isNear ? dz : dz * 3])
      }
    }
    return { gap, way }
  }

  /** Half the width at every sample, from the last time it was written. */
  readonly halves = new Float32Array(SPINE_POINTS)

  /** Points the rays of the fins: open in a glide, shut in a sprint. */
  private aimFins({ spread, steer }: Bearing) {
    const { skull, mane } = this.growth
    for (const { group } of this.rooted) {
      if (group.grows === 'whiskers') {
        this.aimWhisker(group)
        continue
      }
      if (group.grows === 'mane') {
        const share = group.place === 'jaw' ? skull : mane
        for (const plan of group.plans) {
          if (!plan.grows) continue
          const [from, to] = plan.grows
          plan.root = mixed(from, to, share)
        }
        continue
      }
      if (group.grows !== 'fins') continue
      const count = group.plans.length
      const side = Math.sign(group.plans[0]?.root[2] ?? 1)
      const open = clamp(spread + steer * side * 0.45)
      for (const [i, plan] of group.plans.entries()) {
        const share = i / (count - 1)
        const angle = mix(0.16, mix(1.5, 0.35, share), mix(0.25, 1, open))
        const lag = angle * 0.62
        plan.way = [
          -Math.cos(angle),
          -0.16 + 0.1 * share,
          side * Math.sin(angle),
        ]
        plan.tip = [-Math.cos(lag), -0.05, side * Math.sin(lag)]
      }
    }
  }

  /** Short feelers to both sides on a koi, two drawn curves on a dragon. */
  private aimWhisker({ plans }: StrandGroup) {
    const [plan] = plans
    if (!plan) return
    const { skull } = this.growth
    const side = Math.sign(plan.root[2])
    const { koi, dragon } = LIP
    plan.root = [
      mix(koi[0], dragon[0], skull),
      mix(koi[1], dragon[1], skull),
      side * mix(koi[2], dragon[2], skull),
    ]
    const last = plan.knots - 1
    const drawn = WHISKER_WAYS[side < 0 ? 0 : 1]
    plan.ways = Array.from({ length: plan.knots }, (_, i): Vec => {
      const t = i / last
      const bend = Math.sin(t * 5.4)
      const own = unit([
        mix(0.62, -1, Math.min(1, t * 1.5)),
        bend * 0.2,
        side * mix(1, 0.16 + 0.5 * bend, Math.min(1, t * 1.7)),
      ])
      const to = drawn?.[i] ?? own
      return unit([
        mix(own[0], to[0], skull),
        mix(own[1], to[1], skull),
        mix(own[2], to[2], skull),
      ])
    })
  }

  /** The camera moved: everything soft moves with the picture, unshaken. */
  carry(by: number, dx: number, dy: number) {
    const x = (v: number) => v * by + dx
    const y = (v: number) => v * by + dy
    for (const spot of this.spine) {
      spot.x = x(spot.x)
      spot.y = y(spot.y)
      spot.z *= by
    }
    for (const hair of this.lean) {
      hair.x = x(hair.x)
      hair.y = y(hair.y)
    }
    for (const { strands } of this.rooted) {
      for (const strand of strands) strand.carry(by, dx, dy)
    }
    this.lateHead.x = x(this.lateHead.x)
    this.lateHead.y = y(this.lateHead.y)
    const { frame } = this.head
    const [ax, ay, az] = frame.at
    this.head.frame = { ...frame, at: [x(ax), y(ay), az * by] }
  }

  shift(dx: number, dy: number) {
    this.carry(1, dx, dy)
  }

  /** Lies down again wherever its line is now, hair and all. */
  settle() {
    this.isFresh = true
    for (const { strands } of this.rooted) {
      for (const strand of strands) strand.isFresh = true
    }
  }

  groups(): readonly Rooted[] {
    return this.rooted
  }

  /** Writes the strands, one row each. Returns the next free row. */
  writeStrands(sheet: Rows, first: number): number {
    const { data, width } = sheet
    for (const { strands, row } of this.rooted) {
      for (const [i, { knots }] of strands.entries()) {
        const start = (first + row + i) * width * 4
        const last = knots.length - 1
        for (let k = 0; k < width; k++) {
          const place = (k / (width - 1)) * last
          const a = Math.min(last - 1, Math.floor(place))
          const t = place - a
          const from = knots[a]
          const to = knots[a + 1]
          if (!(from && to)) continue
          const near = knots[a - 1] ?? from
          const far = knots[a + 2] ?? to
          const at = start + k * 4
          data[at] = curve(near.x, from.x, to.x, far.x, t)
          data[at + 1] = curve(near.y, from.y, to.y, far.y, t)
          data[at + 2] = curve(near.z, from.z, to.z, far.z, t)
          data[at + 3] = 1
        }
      }
    }
    return first + this.strandCount
  }

  /** Writes the body, two rows. */
  writeBones({ data, width }: Rows, row: number) {
    const { spine, lean, growth, head } = this
    const size = this.unit
    const { frame } = head
    const inside = plus(frame.at, frame.ahead, NOSE_IN * frame.unit)
    for (let i = 0; i < width; i++) {
      const spot = spine[i]
      if (!spot) continue
      const [wide, deep] = girthAt(growth.girth, i / (width - 1))
      const at = (row * width + i) * 4
      const hold = i === 0 ? 1 : 0
      data[at] = mix(spot.x, inside[0], hold)
      data[at + 1] = mix(spot.y, inside[1], hold)
      data[at + 2] = mix(spot.z, inside[2], hold)
      data[at + 3] = spot.roll
      const below = ((row + 1) * width + i) * 4
      const own = size * this.bulkOf(spot) * this.swelling(i / (width - 1))
      data[below] = wide * own
      data[below + 1] = deep * own
      data[below + 2] = lean[i]?.at ?? 0
      data[below + 3] = spot.faded
      this.halves[i] = wide * own
    }
  }
}

const KOI_LEG = { grown: 0, claws: 0, loose: 1 } as const

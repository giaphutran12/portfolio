import {
  type Frame,
  frameOf,
  plus,
  spotIn,
  turned,
  wayIn,
} from '@/components/effects/koi/shared/frame'
import {
  chance,
  clamp,
  mix,
  type Point,
} from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import { carryPoint, splineAlong, straightenFold } from './along-line'
import { BodyLegs } from './body-legs'
import { FREE_SEATS, type Growth, girthAt, KOI, seatAt } from './growth'
import type { Hold, Leg, LegShape } from './leg'
import { ShortHair } from './short-hair'
import { type Knot, Strand } from './strand'
import {
  aimStrands,
  beardOf,
  finsOf,
  type Growing,
  maneOf,
  type Place,
  type StrandGroup,
  tailOf,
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
/** Food on its way down: where on the body, and how big, both 0 to 1. */
export interface Lump {
  at: number
  big: number
}

/** A lump in the throat: how far it bulges, and over what share of the body. */
const LUMP = { high: 0.62, long: 0.017 } as const

/** The thin end of the tail: where it begins, and how far it may bend. */
const TIP = { from: 0.7, mostTurn: 0.5, reach: 2, rounds: 80 } as const

/** The mane bends here, in units of the head. */
const MANE_TURN = [-0.3, -0.35] as const
/** The dragon's head against its body, 1 as it was baked. */
const HEAD_SIZE = 1.04

/** Turns a frame on its side around a spot of its own, not around its middle. */
function turnedAbout(
  frame: Frame,
  [x, y]: readonly [number, number],
  by: number
): Frame {
  const back = turned(frame, 'side', by)
  const pivot = spotIn(frame, [x, y, 0])
  return { ...back, at: plus(pivot, wayIn(back, [x, y, 0]), -frame.unit) }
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
  private rooted: Rooted[]
  /** Empty for the small koi, which never change. */
  readonly legs: readonly Leg[]
  /** Where on the grown body each leg sits. */
  readonly seats: readonly number[]
  shapes: LegShape[] = []
  private readonly bodyLegs = new BodyLegs(this)
  private readonly shortHair = new ShortHair(SPINE_POINTS)
  head: HeadPose
  /** The wind around the dragon. The small koi have none. */
  readonly windField = new WindField()
  /** What blows over all of it, for the hair of the body. */
  readonly breeze: Point = { x: 0, y: 0 }
  clock = 0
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
    const place = clamp(share) * (SPINE_POINTS - 1)
    const i = Math.min(SPINE_POINTS - 2, Math.floor(place))
    const t = place - i
    const spotAt = (k: number) =>
      this.spine[clamp(k, 0, SPINE_POINTS - 1)] as SpinePoint
    const [near, a, b, far] = [i - 1, i, i + 1, i + 2].map(spotAt) as [
      SpinePoint,
      SpinePoint,
      SpinePoint,
      SpinePoint,
    ]
    return frameOf(
      [mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t)],
      [mix(near.x - b.x, a.x - far.x, t), mix(near.y - b.y, a.y - far.y, t), 0],
      mix(a.roll, b.roll, t),
      this.unit * this.bulkAt(share)
    )
  }

  private placeOf(place: Place): Frame {
    const { frame, nod, jaw } = this.head
    if (place === 'head') return frame
    if (place === 'mane') return turnedAbout(frame, MANE_TURN, -nod * 1.1)
    if (place === 'jaw') {
      const shut = (1 - jaw) * JAW_SHUTS * this.growth.skull
      return turnedAbout(frame, HINGE, shut)
    }
    return this.frameAt(place === 'tail' ? 1 : this.seatOf(place.leg))
  }

  /** A share of the body: a fin of the koi, a leg of the dragon. */
  seatOf(leg: number): number {
    const { girth, legs } = this.growth
    const posed = this.seats[leg] ?? 0.05
    const free = FREE_SEATS[leg] ?? posed
    return seatAt(leg, mix(posed, free, legs[leg]?.loose ?? 1), girth)
  }

  holdAt(share: number): Hold {
    return { ...this.frameAt(share), half: this.halfAt(share) }
  }

  /** Follows the line it was given: head, wind, hair, legs and fins. */
  follow(seconds: number, bearing: Bearing) {
    const wind = this.canGrow ? (bearing.wind ?? 0) : 0
    this.clock += seconds
    this.aimHead(bearing)
    this.stirAir(seconds, wind)
    this.shortHair.follow(seconds, this, wind)
    for (const { group } of this.rooted) {
      aimStrands(group, this.growth, bearing)
    }
    this.shapes = this.bodyLegs.move(seconds, {
      pace: clamp(bearing.pace),
      tuck: clamp(bearing.tuck ?? 0),
    })
    this.moveStrands(seconds, bearing, wind)
  }

  private aimHead({ heading, lift, jaw, look }: Bearing) {
    const { yaw = 0, nod = 0, size = HEAD_SIZE } = look ?? {}
    const { skull, head } = this.growth
    const neck = this.spine[0] as SpinePoint
    const base = frameOf(
      [neck.x, neck.y, neck.z],
      [Math.cos(heading), Math.sin(heading), lift],
      neck.roll,
      this.unit * this.bulkOf(neck) * mix(1, size, skull) * head
    )
    const frame = turned(turned(base, 'up', yaw), 'side', nod)
    Object.assign(this.head, { frame, jaw, nod, yaw })
  }

  private moveStrands(seconds: number, bearing: Bearing, wind: number) {
    const weather = {
      clock: this.clock,
      rush: bearing.rush,
      flow: (bearing.flow ?? 0) * this.unit,
      air: this.windField,
      wind,
    }
    for (const { group, strands } of this.rooted) {
      const growth = AMOUNT[group.grows](this.growth)
      const frame = this.placeOf(group.place)
      for (const strand of strands) {
        if (growth <= 0.01) strand.isFresh = true
        else strand.step(frame, seconds, { growth, ...weather })
      }
    }
  }

  /**
   * The thin end follows whatever the body does, a hard flick as well. Where it
   * would fold, it is drawn straighter, more the sharper it is. `share` is how
   * much it flies: in the coil the tail may curl as it likes.
   */
  easeTip(share: number) {
    const { reach, rounds } = TIP
    const mostTurn = mix(Math.PI, TIP.mostTurn, Math.sqrt(share))
    for (let round = 0; round < rounds; round++) {
      let isRound = true
      for (let i = SPINE_POINTS * TIP.from; i < SPINE_POINTS - reach; i++) {
        if (straightenFold(this.spine, i, { reach, mostTurn })) isRound = false
      }
      if (isRound) return
    }
  }

  /** The air moves on, around the body, and with it. */
  private stirAir(seconds: number, wind: number) {
    const { windField, spine, breeze } = this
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
      const blown = windField.at(x, y)
      breeze.x += (blown.x * wind) / spine.length
      breeze.y += (blown.y * wind) / spine.length
    }
  }

  /** Half the width at every sample, from the last time it was written. */
  readonly halves = new Float32Array(SPINE_POINTS)

  /** The camera moved: everything soft moves with the picture, unshaken. */
  carry(by: number, dx: number, dy: number) {
    for (const spot of this.spine) {
      carryPoint(spot, by, dx, dy)
      spot.z *= by
    }
    this.shortHair.carry(by, dx, dy)
    for (const { strands } of this.rooted) {
      for (const strand of strands) strand.carry(by, dx, dy)
    }
    const { frame } = this.head
    const [x, y, z] = frame.at
    this.head.frame = { ...frame, at: [x * by + dx, y * by + dy, z * by] }
  }

  shift(dx: number, dy: number) {
    this.carry(1, dx, dy)
  }

  /** Lies down again wherever its line is now, hair and all. */
  settle() {
    this.shortHair.isFresh = true
    for (const { strands } of this.rooted) {
      for (const strand of strands) strand.isFresh = true
    }
  }

  groups(): readonly Rooted[] {
    return this.rooted
  }

  /** Writes the strands, one row each. Returns the next free row. */
  writeStrands({ data, width }: Rows, first: number): number {
    for (const { strands, row } of this.rooted) {
      for (const [i, { knots }] of strands.entries()) {
        const start = (first + row + i) * width
        const last = knots.length - 1
        for (let k = 0; k < width; k++) {
          const place = (k / (width - 1)) * last
          const from = Math.min(last - 1, Math.floor(place))
          const along = (read: (knot: Knot) => number) =>
            splineAlong(knots, from, place - from, read)
          data.set(
            [along(({ x }) => x), along(({ y }) => y), along(({ z }) => z), 1],
            (start + k) * 4
          )
        }
      }
    }
    return first + this.strandCount
  }

  /** Writes the body, two rows. */
  writeBones({ data, width }: Rows, row: number) {
    const { spine, growth, head, shortHair } = this
    const { frame } = head
    const inside = plus(frame.at, frame.ahead, NOSE_IN * frame.unit)
    for (const [i, spot] of spine.entries()) {
      const share = i / (SPINE_POINTS - 1)
      const [wide, deep] = girthAt(growth.girth, share)
      const unit = this.unit * this.bulkOf(spot) * this.swelling(share)
      const at = i === 0 ? inside : [spot.x, spot.y, spot.z]
      const lean = shortHair.leans[i]?.at ?? 0
      this.halves[i] = wide * unit
      data.set([...at, spot.roll], (row * width + i) * 4)
      data.set(
        [wide * unit, deep * unit, lean, spot.faded],
        ((row + 1) * width + i) * 4
      )
    }
  }
}

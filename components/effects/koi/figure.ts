import {
  beardOf,
  finsOf,
  type Growing,
  type Growth,
  girthAt,
  growthAt,
  maneOf,
  neckManeOf,
  type Place,
  read,
  type StrandGroup,
  tailOf,
  whiskerRoot,
  whiskersOf,
} from './anatomy'
import type { Sheet } from './graphics'
import { LIMB_GIRTH, LIMBS, Limb, TOES } from './limbs'
import { chance, clamp, mix, rise } from './numbers'
import type { Vec } from './sculpt/clay'
import { type Frame, frameOf, plus, turned, unit } from './space'
import { Strand } from './strands'

export const SAMPLES = 64
export const KNOTS = 16
const NOSE_IN = 0.16
const TRIP = Math.PI / 2

/** One sample of the body line, from the head to the tail. */
export interface Sample {
  x: number
  y: number
  z: number
  roll: number
  /** 0 painted, 1 lost in mist. */
  lost: number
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
  /** How hard the legs row, and how much they lie back. */
  pace: number
  tuck: number
  /** 0 at rest, 1 at full speed. */
  rush: number
}

interface Rooted {
  group: StrandGroup
  strands: Strand[]
  row: number
}

export interface HeadPose {
  frame: Frame
  skull: number
  jaw: number
  late: Vec
}

const AMOUNT: Record<Growing, (growth: Growth) => number> = {
  mane: ({ mane }) => mane,
  whiskers: ({ whiskers }) => whiskers,
  fins: ({ fins }) => Math.max(0, fins),
  tail: ({ tail }) => Math.max(0, tail),
  legs: ({ legs }) => legs,
}

export const hingeAt = (dragon: number): readonly [number, number] => [
  mix(0.3, 0.42, dragon),
  mix(-0.1, -0.2, dragon),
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
export class Figure {
  readonly seed: number
  /** Own size, 1 for the leader. */
  readonly size: number
  /** How far away it is: 1 close, smaller against the fall. */
  scale = 1
  readonly canGrow: boolean
  dragon = 0
  growth: Growth = growthAt(0)
  readonly line: Sample[]
  /** Sideways lean of the short hair along the body, and its speed. */
  private lean: { at: number; pace: number; x: number; y: number }[]
  private rooted: Rooted[]
  readonly limbs: Limb[]
  head: HeadPose
  private lateHead = { x: 0, y: 0, px: 0, py: 0 }
  private clock = 0
  private isFresh = true
  strandCount = 0
  /** Set when it leaves the water for good. */
  canFly = false
  /** Share of the body, from the head, that is already gone. */
  eaten = 0
  /** Where light runs over the scales, as a share of the body. */
  glint = -1

  constructor(seed: number, size: number, canGrow: boolean) {
    this.seed = seed
    this.size = size
    this.canGrow = canGrow
    this.line = Array.from({ length: SAMPLES }, () => ({
      x: 0,
      y: 0,
      z: 0,
      roll: 0,
      lost: 0,
    }))
    this.lean = this.line.map(() => ({ at: 0, pace: 0, x: 0, y: 0 }))
    this.limbs = canGrow ? LIMBS.map((plan, i) => new Limb(plan, i * 0.31)) : []
    const groups: StrandGroup[] = [...finsOf(), tailOf(), ...whiskersOf()]
    if (canGrow) {
      groups.push(...maneOf(seed), ...neckManeOf(seed), ...beardOf(seed))
    }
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
      skull: 0,
      jaw: 0,
      late: [0, 0, 0],
    }
  }

  /** Rows it keeps in the sheet of bones, legs or not. */
  get boneRows() {
    return this.canGrow ? 2 + LIMBS.length * (2 + TOES.length * 2) : 2
  }

  get unit() {
    return this.growth.unit * this.size * this.scale
  }

  /** Length of the body behind the head, in pixels. */
  get length() {
    return this.growth.length * this.unit
  }

  grow(dragon: number) {
    this.dragon = dragon
    this.growth = growthAt(dragon)
  }

  frameAt(share: number): Frame {
    const { line } = this
    const place = clamp(share) * (SAMPLES - 1)
    const i = Math.min(SAMPLES - 2, Math.floor(place))
    const t = place - i
    const a = line[i]
    const b = line[i + 1]
    const near = line[Math.max(0, i - 1)]
    const far = line[Math.min(SAMPLES - 1, i + 2)]
    if (!(a && b && near && far)) return this.head.frame
    return frameOf(
      [mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t)],
      [near.x - far.x, near.y - far.y, near.z - far.z],
      mix(a.roll, b.roll, t),
      this.unit
    )
  }

  private placeOf(place: Place): Frame {
    const { head } = this
    if (place === 'head') return head.frame
    if (place === 'tail') return this.frameAt(1)
    if (place !== 'jaw') return this.frameAt(place)
    const [hx, hy] = hingeAt(head.skull)
    const cos = Math.cos(-head.jaw)
    const sin = Math.sin(-head.jaw)
    const moved: Vec = [hx - hx * cos + hy * sin, hy - hx * sin - hy * cos, 0]
    const { frame } = head
    const at = plus(
      plus(frame.at, frame.ahead, moved[0] * frame.unit),
      frame.up,
      moved[1] * frame.unit
    )
    return { ...turned(frame, 'side', -head.jaw), at }
  }

  /** Follows the line it was given: head, legs, mane, fins, in that order. */
  follow(seconds: number, bearing: Bearing) {
    const { line, growth, head } = this
    this.clock += seconds
    const neck = line[0]
    const second = line[3]
    if (!(neck && second)) return

    const roll = neck.roll
    const base = frameOf(
      [neck.x, neck.y, neck.z],
      [Math.cos(bearing.heading), Math.sin(bearing.heading), bearing.lift],
      roll,
      this.unit
    )
    const toward = clamp(roll / 0.75, -1, 1) * growth.side
    const faced = turned(base, 'up', 0.3 * toward)
    head.frame = faced
    head.skull = growth.skull
    head.jaw = bearing.jaw
    this.dragHair(seconds)
    this.bendFur(seconds)
    if (growth.legs > 0) this.row(seconds, bearing)
    this.aimFins(bearing)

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
        })
      }
    }
    this.isFresh = false
  }

  /** The short strokes on the head trail behind it like a flag. */
  private dragHair(seconds: number) {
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
    head.late = [
      clamp((lateHead.x - x) / reach, -0.6, 0.6),
      clamp((lateHead.y - y) / reach, -0.6, 0.6),
      0,
    ]
  }

  private bendFur(seconds: number) {
    const { line, lean } = this
    for (const [i, hair] of lean.entries()) {
      const spot = line[i]
      const next = line[Math.min(SAMPLES - 1, i + 1)]
      const last = line[Math.max(0, i - 1)]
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
      const wanted = clamp(-aside / 260, -0.9, 0.9)
      hair.pace += ((wanted - hair.at) * 130 - hair.pace * 9) * seconds
      hair.at = clamp(hair.at + hair.pace * seconds, -1.2, 1.2)
    }
  }

  private row(seconds: number, { pace, tuck }: Bearing) {
    const { limbs } = this
    for (const limb of limbs) {
      const other = limbs.find(
        ({ plan }) =>
          plan.isFront === limb.plan.isFront && plan.side !== limb.plan.side
      )
      const { share } = limb.plan
      limb.move(this.frameAt(share), girthAt(this.dragon, share), seconds, {
        pace,
        tuck,
        mayReach: other?.step !== 'reach',
      })
    }
  }

  /** Points the rays of the fins: open in a glide, shut in a sprint. */
  private aimFins({ spread, steer }: Bearing) {
    for (const { group } of this.rooted) {
      if (group.grows === 'whiskers') {
        this.aimWhisker(group)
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

  /** The near whisker sweeps under the jaw, the far one over the brow. */
  private aimWhisker({ plans }: StrandGroup) {
    const [plan] = plans
    if (!plan) return
    const side = Math.sign(plan.root[2])
    const roll = this.line[0]?.roll ?? 0
    const near = clamp(roll * side * 1.4, -1, 1) * this.growth.side
    plan.root = whiskerRoot(this.growth.skull, side)
    plan.way = unit([0.62, 0.3 - 0.62 * near, side * 0.85])
    plan.tip = unit([-1, 0.34 - 0.2 * near, side * 0.3])
  }

  shift(dx: number, dy: number) {
    for (const spot of this.line) {
      spot.x += dx
      spot.y += dy
    }
    for (const hair of this.lean) {
      hair.x += dx
      hair.y += dy
    }
    for (const { strands } of this.rooted) {
      for (const strand of strands) strand.shift(dx, dy)
    }
    for (const limb of this.limbs) limb.shift(dx, dy)
    this.lateHead.x += dx
    this.lateHead.y += dy
    const [x, y, z] = this.head.frame.at
    this.head.frame = { ...this.head.frame, at: [x + dx, y + dy, z] }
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

  strandRow(grows: Growing, place?: Place): Rooted | undefined {
    return this.rooted.find(
      ({ group }) =>
        group.grows === grows && (place === undefined || group.place === place)
    )
  }

  /** Writes the strands, one row each. Returns the next free row. */
  writeStrands(sheet: Sheet, first: number): number {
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

  /** Writes body, legs and toes, two rows each. Returns the next free row. */
  writeBones(sheet: Sheet, first: number): number {
    const { data, width } = sheet
    const { line, lean, growth, head } = this
    const size = this.unit
    let row = first
    const inside = plus(head.frame.at, head.frame.ahead, NOSE_IN * size)
    for (let i = 0; i < width; i++) {
      const spot = line[i]
      if (!spot) continue
      const share = i / (width - 1)
      const [wide, deep] = girthAt(this.dragon, share)
      const at = (row * width + i) * 4
      const hold = i === 0 ? 1 : 0
      data[at] = mix(spot.x, inside[0], hold)
      data[at + 1] = mix(spot.y, inside[1], hold)
      data[at + 2] = mix(spot.z, inside[2], hold)
      data[at + 3] = spot.roll
      const below = ((row + 1) * width + i) * 4
      data[below] = wide * size
      data[below + 1] = deep * size
      data[below + 2] = lean[i]?.at ?? 0
      data[below + 3] = share < this.eaten ? 1 : spot.lost
    }
    row += 2
    if (growth.legs <= 0) return row

    for (const limb of this.limbs) {
      const { share } = limb.plan
      const frame = this.frameAt(share)
      const spot = line[Math.round(share * (SAMPLES - 1))]
      const lost = share < this.eaten ? 1 : (spot?.lost ?? 0)
      const shape = limb.shape(frame, girthAt(this.dragon, share), growth.legs)
      const grown = size * growth.legs
      const hipIn = plus(shape.hip, frame.up, 0.16 * size)
      tube(sheet, row, [hipIn, shape.knee, shape.wrist, shape.palm], {
        roll: TRIP,
        lost,
        girth: (t) => read(LIMB_GIRTH, t) * grown,
        depth: 1.12,
        corner: 0.42,
      })
      row += 2
      for (const toe of TOES) {
        toeTube(sheet, row, shape, toe, grown, lost)
        row += 2
      }
    }
    return row
  }
}

interface TubePlan {
  roll: number
  lost: number
  girth: (share: number) => number
  depth: number
  corner: number
}

/** A tube through a few joints, rounded at each. */
function tube(
  { data, width }: Sheet,
  row: number,
  joints: readonly Vec[],
  { roll, lost, girth, depth, corner }: TubePlan
) {
  const lengths = joints.slice(1).map((to, i) => {
    const from = joints[i] ?? to
    return Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
  })
  const whole = lengths.reduce((sum, length) => sum + length, 0) || 1
  const place = (far: number): Vec => {
    let left = clamp(far, 0, whole)
    for (const [i, length] of lengths.entries()) {
      const from = joints[i]
      const to = joints[i + 1]
      if (!(from && to)) break
      if (left <= length || i === lengths.length - 1) {
        const t = clamp(left / (length || 1))
        return [
          mix(from[0], to[0], t),
          mix(from[1], to[1], t),
          mix(from[2], to[2], t),
        ]
      }
      left -= length
    }
    return joints.at(-1) ?? [0, 0, 0]
  }
  const reach = (whole / joints.length) * corner
  for (let i = 0; i < width; i++) {
    const share = i / (width - 1)
    const far = share * whole
    const near = Math.min(reach, far, whole - far)
    const a = place(far - near)
    const b = place(far)
    const c = place(far + near)
    const at = (row * width + i) * 4
    data[at] = (a[0] + 2 * b[0] + c[0]) / 4
    data[at + 1] = (a[1] + 2 * b[1] + c[1]) / 4
    data[at + 2] = (a[2] + 2 * b[2] + c[2]) / 4
    data[at + 3] = roll
    const half = girth(share)
    const below = ((row + 1) * width + i) * 4
    data[below] = half
    data[below + 1] = half * depth
    data[below + 2] = 0
    data[below + 3] = lost
  }
}

/** A toe arches over its knuckle and ends in a hooked claw. */
function toeTube(
  sheet: Sheet,
  row: number,
  shape: ReturnType<Limb['shape']>,
  toe: (typeof TOES)[number],
  grown: number,
  lost: number
) {
  const { palm, wrist, sole, spread, open } = shape
  const fan = toe.aside * mix(0.28, 1.05, open)
  const forward: Vec = toe.back
    ? [-shape.ahead[0], -shape.ahead[1], -shape.ahead[2]]
    : shape.ahead
  const way = unit(plus(forward, spread, fan))
  const root = toe.back ? wrist : palm
  const long = toe.long * grown
  const rootIn = plus(root, shape.ahead, toe.back ? 0.12 * grown : -0.1 * grown)
  const curl = mix(0.75, 0.3, open)
  const knuckle = plus(plus(rootIn, way, long * 0.42), sole, -long * 0.2)
  const nail = plus(
    plus(rootIn, way, long * mix(0.72, 0.86, open)),
    sole,
    long * curl * 0.12
  )
  const hook = plus(
    plus(rootIn, way, long * mix(0.86, 1.12, open)),
    sole,
    long * (curl * 0.6 + 0.12)
  )
  tube(sheet, row, [rootIn, knuckle, nail, hook], {
    roll: TRIP,
    lost,
    girth: (t) =>
      (t < 0.6
        ? 0.092 + 0.02 * Math.sin(t * 14)
        : 0.108 * (1 - rise(0.6, 1, t)) ** 0.75 + 0.004) * grown,
    depth: 1.1,
    corner: 0.62,
  })
}

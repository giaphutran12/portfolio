import { clamp, mix, rise } from './numbers'
import type { Vec } from './sculpt/clay'
import { dot, type Frame, plus, spotIn, unit, wayIn } from './space'

/** Lengths of one leg, in units of the body. */
const UPPER = 0.98
const LOWER = 0.92
const PALM = 0.34
const REACH = UPPER + LOWER - 0.04

const PUSH_LIMIT = 0.62
const FOLD_SECONDS = 0.34
const REACH_SECONDS = 0.38

type Step = 'reach' | 'push' | 'fold'

export interface LimbPlan {
  /** Where on the body, 0 at the head. */
  share: number
  side: 1 | -1
  isFront: boolean
}

export const LIMBS: readonly LimbPlan[] = [
  { share: 0.185, side: 1, isFront: true },
  { share: 0.21, side: -1, isFront: true },
  { share: 0.55, side: -1, isFront: false },
  { share: 0.575, side: 1, isFront: false },
]

export interface LimbShape {
  hip: Vec
  knee: Vec
  wrist: Vec
  palm: Vec
  /** Toes point this way, claws curl toward `sole`. */
  ahead: Vec
  sole: Vec
  spread: Vec
  /** 0 a relaxed foot, 1 claws wide open. */
  open: number
}

const between = (a: Vec, b: Vec, by: number): Vec => [
  mix(a[0], b[0], by),
  mix(a[1], b[1], by),
  mix(a[2], b[2], by),
]

/**
 * A leg that rows. It reaches forward, plants its foot in the water, lets the
 * body pull past it, then folds and comes round again.
 */
export class Limb {
  readonly plan: LimbPlan
  step: Step = 'fold'
  private age = 0
  private foot: Vec = [0, 0, 0]
  private slip: Vec = [0, 0, 0]
  private from: Vec = [0, 0, 0]
  open = 0
  private isFresh = true
  /** Push on the body, in the page plane, as a share of its full stroke. */
  effort = 0

  constructor(plan: LimbPlan, age: number) {
    this.plan = plan
    this.age = age
  }

  private spotFor(frame: Frame, x: number, y: number, z: number): Vec {
    const { side } = this.plan
    return spotIn(frame, [x, y, z * side])
  }

  hipAt(frame: Frame, [wide, deep]: readonly [number, number]): Vec {
    return this.spotFor(frame, 0, -deep * 0.42, wide * 0.72)
  }

  /**
   * `pace` 0 to 1 is how hard it rows, `tuck` 0 to 1 how much it lies back
   * along the body in a sprint.
   */
  move(
    frame: Frame,
    girth: readonly [number, number],
    seconds: number,
    { pace, tuck, mayReach }: { pace: number; tuck: number; mayReach: boolean }
  ) {
    const { isFront } = this.plan
    const hip = this.hipAt(frame, girth)
    const size = frame.unit
    const forward = this.spotFor(
      frame,
      isFront ? 1.35 : 1.0,
      isFront ? -0.95 : -1.15,
      1.0
    )
    const behind = this.spotFor(frame, isFront ? -0.95 : -1.15, -0.85, 0.7)
    const lying = this.spotFor(frame, isFront ? -1.5 : -1.62, -0.42, 0.42)
    const rest = between(behind, lying, tuck)
    if (this.isFresh) {
      this.isFresh = false
      this.foot = rest
      this.from = rest
    }
    this.age += seconds
    this.effort = 0

    if (this.step === 'reach') {
      const share = clamp(
        this.age / mix(REACH_SECONDS * 1.6, REACH_SECONDS, pace)
      )
      const eased = share * share * (3 - 2 * share)
      const lift = Math.sin(share * Math.PI) * 0.35 * size
      this.foot = plus(between(this.from, forward, eased), frame.up, lift)
      this.open +=
        (rise(0.35, 0.9, share) - this.open) * Math.min(1, seconds * 14)
      if (share >= 1) {
        this.step = 'push'
        this.age = 0
        this.slip = [0, 0, 0]
      }
    } else if (this.step === 'push') {
      this.foot = plus(this.foot, this.slip, seconds)
      const reach: Vec = [
        this.foot[0] - hip[0],
        this.foot[1] - hip[1],
        this.foot[2] - hip[2],
      ]
      const lead = dot(reach, frame.ahead) / size
      this.open += (1 - this.open) * Math.min(1, seconds * 12)
      this.effort = clamp((1.35 - lead) / 0.8) * clamp((lead + 1.1) / 0.8)
      const tooFar = Math.hypot(...reach) > REACH * size * 1.04
      if (lead < -PUSH_LIMIT || tooFar || this.age > 2.4) this.fold()
    } else {
      const share = clamp(this.age / FOLD_SECONDS)
      const pull = 1 - Math.exp(-seconds * mix(9, 16, share))
      this.foot = between(this.foot, rest, pull)
      this.open += (0.12 - this.open) * Math.min(1, seconds * 9)
      const wait = mix(1.1, 0.12, pace)
      if (mayReach && tuck < 0.6 && this.age > FOLD_SECONDS + wait) {
        this.step = 'reach'
        this.age = 0
        this.from = this.foot
      }
    }
    const arm: Vec = [
      this.foot[0] - hip[0],
      this.foot[1] - hip[1],
      this.foot[2] - hip[2],
    ]
    const far = Math.hypot(...arm)
    if (far > REACH * size) {
      this.foot = plus(hip, unit(arm), REACH * size)
    }
  }

  private fold() {
    this.step = 'fold'
    this.age = 0
    this.from = this.foot
  }

  shift(dx: number, dy: number) {
    this.foot = [this.foot[0] + dx, this.foot[1] + dy, this.foot[2]]
    this.from = [this.from[0] + dx, this.from[1] + dy, this.from[2]]
  }

  /** Solves shoulder, elbow and wrist for where the foot is now. */
  shape(
    frame: Frame,
    girth: readonly [number, number],
    grown: number
  ): LimbShape {
    const hip = this.hipAt(frame, girth)
    const size = frame.unit * grown
    const { isFront, side } = this.plan
    const foot = between(hip, this.foot, grown)
    const arm: Vec = [foot[0] - hip[0], foot[1] - hip[1], foot[2] - hip[2]]
    const far = Math.max(1e-3, Math.hypot(...arm))
    const line = unit(arm)
    const a = UPPER * size
    const b = LOWER * size
    const reach = Math.min(far, a + b - 0.01)
    const cos = clamp((a * a + reach * reach - b * b) / (2 * a * reach), -1, 1)
    const sin = Math.sqrt(1 - cos * cos)
    const bend = wayIn(
      frame,
      isFront ? [-1, 0.35, 0.5 * side] : [1, 0.5, 0.6 * side]
    )
    const flat = plus(bend, line, -dot(bend, line))
    const pole = unit(flat)
    const knee = plus(plus(hip, line, a * cos), pole, a * sin)
    const shin = unit([foot[0] - knee[0], foot[1] - knee[1], foot[2] - knee[2]])
    const wrist = plus(knee, shin, b)
    const forward = wayIn(frame, [0.9, -0.5, 0.25 * side])
    const trail = wayIn(frame, [-1, -0.25, 0.1 * side])
    const wanted = unit(between(trail, forward, this.open))
    const ahead = unit(plus(wanted, shin, 0.55))
    const spreadWay = wayIn(frame, [0.1, 0.25, 1])
    const spread = unit(plus(spreadWay, ahead, -dot(spreadWay, ahead)))
    const sole: Vec = [
      ahead[1] * spread[2] - ahead[2] * spread[1],
      ahead[2] * spread[0] - ahead[0] * spread[2],
      ahead[0] * spread[1] - ahead[1] * spread[0],
    ]
    const down = wayIn(frame, [0, -1, 0])
    const flip = dot(sole, down) < 0 ? -1 : 1
    return {
      hip,
      knee,
      wrist,
      palm: plus(wrist, ahead, PALM * size),
      ahead,
      sole: [sole[0] * flip, sole[1] * flip, sole[2] * flip],
      spread,
      open: this.open,
    }
  }
}

/** Half width of a leg from hip (0) to palm (1), in units. */
export const LIMB_GIRTH = [
  [0, 0.4],
  [0.12, 0.42],
  [0.28, 0.3],
  [0.42, 0.175],
  [0.5, 0.185],
  [0.6, 0.19],
  [0.74, 0.125],
  [0.86, 0.105],
  [0.95, 0.15],
  [1, 0.13],
] as const

/** Four toes: how far each stands to the side, and how long it is. */
export const TOES = [
  { aside: -0.78, back: 0, long: 0.95 },
  { aside: -0.08, back: 0, long: 1.12 },
  { aside: 0.62, back: 0, long: 1.0 },
  { aside: 0.25, back: 1, long: 0.72 },
] as const

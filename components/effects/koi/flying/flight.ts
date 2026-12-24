import {
  type AnimalBody,
  type Bearing,
  SPINE_POINTS,
  type SpinePoint,
} from '@/components/effects/koi/body/animal-body'
import { Chewing, GAPE } from '@/components/effects/koi/eating/chewing'
import {
  FASTEST_TURN,
  type FlightCourse,
  stepFlight,
} from '@/components/effects/koi/motion/flight-motion'
import type { SmoothPath } from '@/components/effects/koi/motion/smooth-path'
import {
  clamp,
  mix,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import {
  type Dice,
  makeDice,
  Wander,
} from '@/components/effects/koi/shared/random'
import type { Vec3 } from '@/components/effects/koi/shared/vectors'
import { heightOver } from './body-crossing'
import { TrailingSpine } from './trailing-spine'

/** One place the head has been. The body comes through the same place. */
interface TrackPoint {
  x: number
  y: number
  z: number
  roll: number
  perspective: number
}

const STRIDE = 6
const LOOK = 14
const MEMORY = 1400
/** Quickest it rolls over its back to the other side. */
export const FASTEST_ROLL = 2.2
const UPRIGHT = 1.42
/** In a dive the page flies past, and it may turn as quickly as this. */
export const DIVE_TURN = 13
/** The track of a dive is laid in pieces of so many pixels. */
const FINE = 12
/** The body evens out what the head did over so many units, to either side. */
const HEAVY = 3.4
/** A leap lifts the head, and the neck comes along, up to this share. */
const LEAPS = 0.24
/** So long until the body hangs loose, after the coil of the fall. */
const LOOSENS = 6.5
/** From here back the tail swings, widest at its tip, in units of the body. */
const LASHES = 0.4
const LASH = 1.5
/** How long each swing is, and how quickly it runs to the tip. */
const LASH_LONG = 3.6
const LASH_PACE = 3.2
/** The tightest bend of a dive, in half widths of its body. */
const DIVE_BEND = 5
/** The tail swings so far in the fastest dive, in units of the body. */
const WHIP = 1.2

/** What a dive asks for in one tick. */
export interface DiveCourse {
  heading: number
  speed: number
  /** Quickest turn, in radians a second. */
  nimble: number
  /** How firmly it turns onto its heading. */
  keen: number
  /** How fast it reaches its speed, a second. */
  eager: number
  /** Pixels a second squared, in either direction. */
  acceleration: number
  /** 0 as in usual flight, 1 stretched out, legs back, tail whipping. */
  stretch: number
  /** The side to turn to when the way leads right back: -1 or 1. */
  side: number
  jaw: number
}

/**
 * How the head is held in the air, so that the reader sees a face: turned
 * toward them, a little up, the jaw open. `roll` is a view from the side.
 */
const FACE = { roll: 1.62, yaw: 0.5, nod: 0.3, lift: 0.98, jaw: 0.3 } as const
/** The head rolls over faster than the body: nobody looks at its top for long. */
export const FASTEST_FACE = 3.5
const FACE_PULL = 60
/** So far his head goes back with his jaws wide open, in radians. */
const THROWS_BACK = 0.42
const FASTEST_THROW = 0.8
/** And it nods no faster than this, food or not. */
const FASTEST_NOD = 2.1
/** The neck takes up the difference between head and body over this share. */
const NECK = 0.2
/** Half the width of the head with its mouth open, in units of the body. */
const HEAD = 0.9
/** How firmly the head rises over its body, and how softly it comes down. */
const RISE_PULL = 90
const SINK_PULL = 5
const HOME_PULL = 40
/** How the track home holds the head, where it takes over again. */
const AT_HOME = { yaw: 0.24, nod: 0.3 } as const

/** How much smaller the far end of the body looks when it flies. */
const flyingPerspective = (share: number) => mix(1, 0.36, rise(0.04, 1, share))

/**
 * The dragon in the air. The head flies, and the whole body runs through the
 * same track. It never flips: it turns only so fast, always the shorter way,
 * and it rolls to its other side slowly, over its back.
 */
export class Flight {
  readonly animalBody: AnimalBody
  private flownTrack: TrackPoint[] = []
  /** Distance flown since the last written step. */
  private pxSinceTrackPoint = 0
  x = 0
  y = 0
  z = 0
  /** How far it has risen, and how fast, to roll over its own body. */
  private crossingHeight = 0
  private crossingRiseSpeed = 0
  heading = 0
  turnSpeed = 0
  speed = 200
  roll = UPRIGHT
  private rollSpeed = 0
  /** The roll of the head itself, ahead of the body. */
  headRoll = UPRIGHT
  private headRollSpeed = 0
  /** 1 when it flies left with its back up, -1 to the right. */
  private backSide = 1
  private secondsOnWrongSide = 0
  /** Which way it turns when the goal is right behind it. */
  private chosenTurnSide = 0
  /** How far the face looks into the bend, in radians. */
  private lead = 0
  /** How far the head is thrown back now, to open wide. */
  private headThrownBack = 0
  /** How far the head has leapt off its way, to the right. */
  private leapPx = 0
  private clock = 0
  private waver: Wander
  private dice: Dice
  private jaw = 0
  /** 1 while the thin end of the tail is kept from folding. */
  private tailTipBlend = 0
  readonly chewing = new Chewing()
  private yaw = 0
  private nod = 0
  private lift = 0
  /** 0 the sizes it had on the rail, 1 those of free flight. */
  flightBlend = 1
  /** 0 the body lies as on the rail, 1 it hangs loose behind the head. */
  private loosenessBlend = 1
  /** The same for its sizes alone. Homeward they belong to the places it passes. */
  private flightSizeBlend = 1
  /** How far back on the track each sample of the body lies. */
  private readonly spans = new Float64Array(SPINE_POINTS)
  /** On its way back to the rail: it takes the sizes from there again. */
  isGoingHome = false
  /** The end of the way home, along the rail itself. */
  isOnFallPath = false
  perspectiveNow = 1
  private riddenPx = 0
  /** How far it is stretched out for a dive, 0 to 1. */
  diveBlend = 0
  /** How much the tail swings. It waits until the body is straight. */
  private tailWhip = 0

  constructor(figure: AnimalBody) {
    this.animalBody = figure
    this.dice = makeDice(figure.seed + 0.77)
    this.waver = new Wander(this.dice, 0.5, 2.4)
  }

  /** Flies on from the line it lies on right now, head first. */
  begin(speed: number, heading?: number) {
    const { spine } = this.animalBody
    const [neck, second] = spine
    if (!(neck && second)) return
    const turns = Math.round(neck.roll / (Math.PI * 2)) * Math.PI * 2
    const track: TrackPoint[] = []
    let far = 0
    let next = 0
    for (let i = 1; i < spine.length; i++) {
      const a = spine[i - 1]
      const b = spine[i]
      if (!(a && b)) continue
      const gap = Math.hypot(b.x - a.x, b.y - a.y)
      while (next <= far + gap && gap > 0) {
        track.push(stepBetween(a, b, (next - far) / gap, turns))
        next += STRIDE
      }
      far += gap
    }
    this.flownTrack = track
    this.x = neck.x
    this.y = neck.y
    this.z = neck.z
    this.crossingHeight = 0
    this.crossingRiseSpeed = 0
    this.heading = heading ?? Math.atan2(neck.y - second.y, neck.x - second.x)
    this.speed = speed
    this.roll = neck.roll - turns
    this.rollSpeed = 0
    this.headRoll = this.roll
    this.headRollSpeed = 0
    this.yaw = this.animalBody.head.yaw / (Math.sin(this.headRoll) || 1)
    this.nod = this.animalBody.head.nod
    this.lift = 0
    this.turnSpeed = 0
    this.lead = 0
    this.pxSinceTrackPoint = 0
    this.chosenTurnSide = 0
    this.backSide = this.roll >= 0 ? 1 : -1
    this.secondsOnWrongSide = 0
    this.flightBlend = 0
    this.loosenessBlend = 0
    this.flightSizeBlend = 0
    this.jaw = this.animalBody.head.jaw
    this.chewing.forget()
    this.leapPx = 0
    this.animalBody.lump = null
  }

  /** A whole body laid out behind a spot, for an entrance from out of view. */
  enter(x: number, y: number, heading: number, speed: number) {
    const { animalBody } = this
    this.backSide = Math.cos(heading) <= 0 ? 1 : -1
    const roll = this.backSide * UPRIGHT
    for (const [i, spot] of animalBody.spine.entries()) {
      const share = i / (SPINE_POINTS - 1)
      const far = share * animalBody.length * 0.7
      const bend = Math.sin(far / 230) * 46 * rise(0, 300, far)
      spot.x = x - Math.cos(heading) * far - Math.sin(heading) * bend
      spot.y = y - Math.sin(heading) * far + Math.cos(heading) * bend
      spot.z = 0
      spot.roll = roll
      spot.perspective = flyingPerspective(share)
      spot.faded = 0
    }
    this.begin(speed, heading)
    this.flightBlend = 1
    this.loosenessBlend = 1
    this.flightSizeBlend = 1
    this.diveBlend = 0
    this.tailWhip = 0
    animalBody.settle()
  }

  /** Smallest circle it can fly, in pixels. */
  get radius() {
    const least = Math.max(80, this.animalBody.halfAt(0.1) * 2.6)
    return Math.max(least, this.speed / FASTEST_TURN)
  }

  /** The turn it needs, always the shorter way, and the same way until it is done. */
  private turnTo(wish: number): number {
    let off = turnBetween(this.heading, wish)
    if (Math.abs(off) > 2.5) {
      this.chosenTurnSide ||= Math.sign(
        Math.abs(this.turnSpeed) > 0.1 ? this.turnSpeed : off
      )
      if (Math.sign(off) !== this.chosenTurnSide)
        off += this.chosenTurnSide * Math.PI * 2
    } else this.chosenTurnSide = 0
    return off
  }

  step(seconds: number, course: FlightCourse) {
    this.clock += seconds
    const loose = 1 - (course.steady ?? 0)
    const waver = this.waver.step(seconds) * 0.2
    const wave =
      Math.sin(this.clock * mix(1.3, 2, clamp(this.speed / 900))) * 0.26
    const sway = (waver + wave) * loose
    stepFlight(this, seconds, {
      off: course.turnToMake ?? this.turnTo(course.heading + sway),
      speed: course.speed,
      radius: Math.max(course.radius ?? 0, this.radius),
      drive: course.drive ?? 0,
    })
    this.z += (0 - this.z) * Math.min(1, seconds * 1.4)
    this.relax(seconds)
    this.finishTick(seconds, course)
  }

  /**
   * One tick of a dive. It is far quicker than `step` and has no whims, but the
   * body still runs through every place where the head has been.
   */
  flyDive(
    seconds: number,
    {
      heading,
      speed,
      nimble,
      keen,
      eager,
      acceleration,
      stretch,
      side,
      jaw,
    }: DiveCourse
  ) {
    this.clock += seconds
    const change = (speed - this.speed) * Math.min(1, seconds * eager)
    const limit = seconds * acceleration
    this.speed += clamp(change, -limit, limit)
    this.z += (0 - this.z) * Math.min(1, seconds * 6)
    this.diveBlend += (stretch - this.diveBlend) * Math.min(1, seconds * 14)
    this.tailWhip += (stretch - this.tailWhip) * Math.min(1, seconds * 3.5)
    /** In one tick it may fly 150 pixels, and the body wants a round bend. */
    const parts = Math.ceil((this.speed * seconds) / FINE)
    const part = seconds / parts
    for (let i = 0; i < parts; i++) {
      this.turnInDive(part, { heading, nimble, keen, side })
      this.x += Math.cos(this.heading) * this.speed * part
      this.y += Math.sin(this.heading) * this.speed * part
      this.extendTrack(this.speed * part)
    }
    /** Look straight ahead in a dive. Ease the lead out rather than
     * amplifying a quick reversal with a second turn of the head. */
    const lead = stretch ? 0 : clamp(this.turnSpeed * 0.08, -0.2, 0.2)
    this.lead += (lead - this.lead) * Math.min(1, seconds * 10)
    this.moveHead(seconds, { jaw })
    this.leap(seconds)
  }

  /** Turns quickly, by the shorter side, or by `side` when it is right behind. */
  private turnInDive(
    seconds: number,
    {
      heading,
      nimble,
      keen,
      side,
    }: Pick<DiveCourse, 'heading' | 'nimble' | 'keen' | 'side'>
  ) {
    let off = turnBetween(this.heading, heading)
    if (Math.abs(off) > 2) {
      this.chosenTurnSide ||= side
      if (Math.sign(off) !== this.chosenTurnSide)
        off += this.chosenTurnSide * Math.PI * 2
    } else this.chosenTurnSide = 0
    const fastest = Math.min(nimble, this.speed / this.tightest)
    const wanted = clamp(off * keen, -fastest, fastest)
    const slew = nimble * seconds * 11
    this.turnSpeed += clamp(wanted - this.turnSpeed, -slew, slew)
    this.heading += this.turnSpeed * seconds
  }

  /** The tightest bend of a dive, in pixels. */
  get tightest() {
    return Math.max(85, this.animalBody.halfAt(0.1) * DIVE_BEND)
  }

  private finishTick(seconds: number, course: Partial<FlightCourse>) {
    this.lead = clamp(this.turnSpeed * 0.08, -0.2, 0.2)
    this.moveHead(seconds, course)
    this.rollOver(seconds)
    this.leap(seconds)
    this.aside(this.chewing.reach(seconds))
    this.extendTrack(this.speed * seconds)
  }

  /** He leaps to the side of his back, with the head and the neck alone. */
  private leap(seconds: number) {
    this.leapPx += this.chewing.leap(
      seconds,
      this.animalBody.unit * this.backSide
    )
  }

  /** Off its way, to the right. */
  private aside(by: number) {
    this.x -= Math.sin(this.heading) * by
    this.y += Math.cos(this.heading) * by
  }

  /** Where the food lies that he holds: in his teeth, or tossed up before them. */
  get held(): { x: number; y: number } {
    const { x, y } = this.betweenJaws
    const { ahead, unit } = this.animalBody.head.frame
    const far = this.chewing.ahead * unit
    return { x: x + ahead[0] * far, y: y + ahead[1] * far }
  }

  /** Like a snake: where its way leads over its own body, the head goes higher. */
  private rollOver(seconds: number) {
    const { animalBody, x, y, heading, turnSpeed, speed } = this
    const height = heightOver(
      {
        x,
        y,
        heading,
        turnSpeed,
        speed,
        half: Math.max(animalBody.halfAt(0.1), animalBody.unit * HEAD),
      },
      this.flownTrack,
      {
        stride: STRIDE,
        length: animalBody.length,
        halfAt: (share) => animalBody.halfAt(share),
      }
    )
    /** The track home has its own depth, and its loops are clear of each other. */
    const wanted =
      height === null || this.isOnFallPath ? 0 : Math.max(0, height - this.z)
    const isRising = wanted > this.crossingHeight
    const free = isRising ? RISE_PULL : SINK_PULL
    const pull = this.isOnFallPath ? HOME_PULL : free
    this.crossingRiseSpeed +=
      ((wanted - this.crossingHeight) * pull -
        this.crossingRiseSpeed * 2 * Math.sqrt(pull)) *
      seconds
    this.crossingHeight += this.crossingRiseSpeed * seconds
  }

  /** Rolls body and head, and turns the face to where it looks. */
  private moveHead(
    seconds: number,
    { jaw = FACE.jaw, look, hungry = 0 }: Partial<FlightCourse>
  ) {
    this.rollUpright(seconds)
    this.jaw +=
      (jaw - this.jaw) * Math.min(1, seconds * (jaw > this.jaw ? 13 : 6))
    const meal = this.chewing.chew(seconds, { jaw: this.jaw, hungry })
    if (meal) {
      this.jaw = meal.jaw
      this.animalBody.lump = meal.lump
    }
    this.chewing.throwHead(seconds)
    this.throwHeadBack(seconds)
    this.flightBlend = clamp(
      this.flightBlend + (this.isGoingHome ? -seconds : seconds) / 2.6
    )
    this.loosenessBlend = clamp(
      this.loosenessBlend +
        (this.isGoingHome ? -seconds / 2.6 : seconds / LOOSENS)
    )
    /** On the rail again the tail takes back the curl it has there. */
    this.tailTipBlend = clamp(
      this.tailTipBlend + (this.isOnFallPath ? -seconds / 0.7 : seconds / 1.5)
    )
    this.flightSizeBlend = this.isGoingHome
      ? 0
      : clamp(this.flightSizeBlend + seconds / 2.6)
    const held = this.isGoingHome ? AT_HOME : FACE
    let yaw: number = held.yaw
    let nod: number = held.nod
    if (look) {
      const off = turnBetween(
        this.heading,
        Math.atan2(look.y - this.y, look.x - this.x)
      )
      const most = 0.25 + 0.55 * hungry
      const by = off * this.backSide * mix(0.5, 0.9, hungry)
      if (Math.abs(off) < 1.6) nod += clamp(by, -most, most)
      yaw *= 0.85
    }
    this.yaw += (yaw - this.yaw) * Math.min(1, seconds * 3)
    const nods = (nod - this.nod) * Math.min(1, seconds * mix(3, 11, hungry))
    this.nod += clamp(nods, -FASTEST_NOD * seconds, FASTEST_NOD * seconds)
    const lift = this.isGoingHome ? 0 : FACE.lift
    this.lift += (lift - this.lift) * Math.min(1, seconds * 3)
  }

  private relax(seconds: number) {
    this.diveBlend -= this.diveBlend * Math.min(1, seconds * 5)
    this.tailWhip -= this.tailWhip * Math.min(1, seconds * 5)
  }

  /** Starts along the way home, where `scale` is the size of the animal. */
  startWayHome(scale: number) {
    this.riddenPx = 0
    const { spans, flownTrack, animalBody } = this
    let i = 0
    for (const [k, step] of flownTrack.entries()) {
      const far = this.pxSinceTrackPoint + (k - 1) * STRIDE
      while (i < SPINE_POINTS - 2 && (spans[i + 1] ?? 0) < far) i++
      const start = spans[i] ?? 0
      const gap = (spans[i + 1] ?? 0) - start
      const share = gap > 0 ? clamp((far - start) / gap) : 0
      const { spine } = animalBody
      step.perspective = mix(
        spine[i]?.perspective ?? 1,
        spine[i + 1]?.perspective ?? 1,
        share
      )
    }
    this.isGoingHome = true
    this.flightSizeBlend = 0
    this.resize(scale)
  }

  /** Off again before it was home. Nothing changes its size at once. */
  leaveWayHome() {
    this.isGoingHome = false
    this.isOnFallPath = false
    this.resize(this.animalBody.scale * this.perspectiveHere)
    this.perspectiveNow = 1
  }

  get perspectiveHere() {
    return this.flownTrack[0]?.perspective ?? 1
  }

  /** Another scale, and nothing looks any bigger or smaller for it. */
  private resize(scale: number) {
    const { animalBody, flownTrack } = this
    const by = animalBody.scale / scale
    for (const step of flownTrack) step.perspective *= by
    animalBody.scale = scale
  }

  /** Follows a designed path at its own speed. Returns the share behind it. */
  follow(
    seconds: number,
    ride: SmoothPath,
    {
      speed,
      jaw,
      nimble = 1.35,
      eager = 3,
    }: { speed: number; jaw: number; nimble?: number; eager?: number }
  ): number {
    this.clock += seconds
    this.relax(seconds)
    this.speed += (speed - this.speed) * Math.min(1, seconds * eager)
    const ahead = ride.turnAt(this.riddenPx, LOOK * 2)
    const slowest = (FASTEST_TURN * nimble * LOOK * 2) / Math.max(1e-3, ahead)
    const far = Math.min(this.speed, slowest) * seconds
    this.riddenPx += far
    const at = ride.at(this.riddenPx)
    const next = ride.at(this.riddenPx + LOOK)
    const before = ride.at(this.riddenPx - LOOK)
    this.x = at[0]
    this.y = at[1]
    this.z = at[2]
    const way = Math.atan2(next[1] - before[1], next[0] - before[0])
    const step = turnBetween(this.heading, way) * Math.min(1, seconds * 14)
    this.heading += step
    this.turnSpeed += (step / Math.max(seconds, 1e-3) - this.turnSpeed) * 0.2
    this.speed = far / Math.max(seconds, 1e-3)
    this.finishTick(seconds, { jaw })
    return this.riddenPx / ride.length
  }

  /** Back up: it rolls over slowly when it has flown the other way a while. */
  private rollUpright(seconds: number) {
    const across = -Math.cos(this.heading)
    const isOther =
      Math.sign(across) !== this.backSide && Math.abs(across) > 0.3
    this.secondsOnWrongSide = isOther ? this.secondsOnWrongSide + seconds : 0
    if (this.secondsOnWrongSide > 0.1) {
      this.backSide = Math.sign(across)
      this.secondsOnWrongSide = 0
    }
    const lean = clamp(this.turnSpeed * 0.12, -0.25, 0.25)
    const pull =
      (this.backSide * UPRIGHT + lean - this.roll) * 9 - this.rollSpeed * 6.4
    this.rollSpeed = clamp(
      this.rollSpeed + pull * seconds,
      -FASTEST_ROLL,
      FASTEST_ROLL
    )
    this.roll += this.rollSpeed * seconds
    /** Homeward the head lies as the body does, as on the track. */
    const upright = this.isGoingHome ? this.roll : this.backSide * FACE.roll
    const turn =
      (upright - this.headRoll) * FACE_PULL -
      this.headRollSpeed * 2 * Math.sqrt(FACE_PULL)
    this.headRollSpeed = clamp(
      this.headRollSpeed + turn * seconds,
      -FASTEST_FACE,
      FASTEST_FACE
    )
    this.headRoll += this.headRollSpeed * seconds
  }

  /** Notes the way in even strides, so distance along the track is true. */
  private extendTrack(far: number) {
    const { flownTrack } = this
    const [head] = flownTrack
    if (!head) return
    const { x, y, roll } = this
    const z = this.z + this.crossingHeight
    const now: TrackPoint = {
      x,
      y,
      z,
      roll,
      perspective: mix(head.perspective, this.perspectiveNow, 0.06),
    }
    const was = { ...head }
    const start = this.pxSinceTrackPoint
    const end = start + far
    for (let at = STRIDE; at <= end; at += STRIDE) {
      const share = far > 0 ? clamp((at - start) / far) : 1
      Object.assign(head, blendStep(was, now, share))
      flownTrack.splice(1, 0, { ...head })
    }
    Object.assign(head, now)
    this.pxSinceTrackPoint = end % STRIDE
    if (flownTrack.length > MEMORY) flownTrack.length = MEMORY
  }

  private placeAt(far: number): TrackPoint {
    const { flownTrack, pxSinceTrackPoint } = this
    const [head] = flownTrack
    const last = flownTrack.at(-1)
    if (!(head && last)) {
      return { x: this.x, y: this.y, z: this.z, roll: 0, perspective: 1 }
    }
    if (far <= pxSinceTrackPoint) {
      return blendStep(
        head,
        flownTrack[1] ?? head,
        pxSinceTrackPoint > 0 ? far / pxSinceTrackPoint : 0
      )
    }
    const place = (far - pxSinceTrackPoint) / STRIDE + 1
    const i = Math.min(flownTrack.length - 2, Math.floor(place))
    const from = flownTrack[i]
    const to = flownTrack[i + 1]
    if (!(from && to)) return last
    return blendStep(from, to, Math.min(1, place - i))
  }

  /**
   * The body has weight. It does not run through every dart of the head, but
   * cuts the corners, and the more so the farther back it is.
   */
  private bodyAt(far: number): TrackPoint {
    const here = this.placeAt(far)
    const wide =
      Math.min(far * 0.4, this.animalBody.unit * HEAVY) *
      this.flightBlend *
      (1 - this.diveBlend)
    if (wide < 1) return here
    const a = this.placeAt(far - wide)
    const b = this.placeAt(far - wide / 2)
    const c = this.placeAt(far + wide / 2)
    const d = this.placeAt(far + wide)
    return {
      ...here,
      x: (a.x + d.x + 2 * (b.x + here.x + c.x)) / 8,
      y: (a.y + d.y + 2 * (b.y + here.y + c.y)) / 8,
    }
  }

  /** Which way the head flew there, with its darts evened out. */
  private wayAt(far: number): number {
    const here = this.bodyAt(far)
    const back = this.bodyAt(far + 9)
    return Math.atan2(here.y - back.y, here.x - back.x)
  }

  /** Lays the body out behind the head. A slow wave runs down it. */
  pose(seconds: number) {
    const {
      animalBody,
      speed,
      flightBlend,
      flightSizeBlend,
      spans,
      clock,
      diveBlend,
    } = this
    const { spine: line, unit } = animalBody
    const gap = animalBody.length / (SPINE_POINTS - 1)
    const calm = clamp(1.1 - speed / 1100, 0.2, 1) * flightBlend
    let far = 0
    let last = this.placeAt(0)
    /** Cut corners are shorter: so much more of the track goes into the body. */
    let taken = 1
    let step = 0
    const loose = Math.min(rise(0, 1, this.loosenessBlend), flightBlend)
    /** On the rail he lies exactly where it leads, not nearly. */
    const hangs = rise(0, 0.3, loose)
    const spine = new TrailingSpine(last, this.wayAt(0), loose)
    for (const [i, spot] of line.entries()) {
      const share = i / (SPINE_POINTS - 1)
      const near = mix(
        last.perspective,
        flyingPerspective(share),
        flightSizeBlend
      )
      if (i > 0) {
        const there = this.placeAt(far + gap * near)
        const next = mix(
          there.perspective,
          flyingPerspective(share),
          flightSizeBlend
        )
        step = (gap * (near + next)) / 2
        far += step * taken
      }
      spans[i] = far
      const here = this.bodyAt(far)
      const made = Math.hypot(here.x - last.x, here.y - last.y)
      if (made > 0) taken = clamp((taken * step) / made, 1, 1.4)
      const hung = spine.next(this.wayAt(far), { long: step, share })
      const x = mix(here.x, hung.x, hangs)
      const y = mix(here.y, hung.y, hangs)
      const wave =
        Math.sin(far / (unit * 3.4) - clock * 2.1) *
        unit *
        0.42 *
        near *
        calm *
        rise(0.03, 0.3, share)
      const whip =
        Math.sin(far / (unit * 6) - clock * 11) *
        unit *
        WHIP *
        this.tailWhip *
        near *
        share ** 1.5
      const lash =
        Math.sin(far / (unit * LASH_LONG) - clock * LASH_PACE) *
        unit *
        LASH *
        loose ** 3 *
        rise(LASHES, 1, share)
      const aside = wave + whip + lash - this.leapPx * rise(LEAPS, 0, share)
      spot.x = x + Math.sin(spine.way) * aside
      spot.y = y - Math.cos(spine.way) * aside
      spot.z = here.z - share * 60 * flightBlend
      spot.roll = here.roll + (this.headRoll - this.roll) * rise(NECK, 0, share)
      spot.perspective = near
      spot.faded = 0
      last = here
    }
    const bearing: Bearing = {
      heading: this.heading + this.lead,
      lift: 0,
      jaw: this.jaw,
      spread: 0.4,
      steer: 0,
      pace: clamp(0.3 + Math.abs(this.turnSpeed) * 0.25 + speed / 2400),
      rush: clamp(speed / 1000, 0.25, 1),
      tuck: diveBlend,
      wind: 1,
      look: this.gaze,
    }
    animalBody.easeTip(this.tailTipBlend)
    animalBody.follow(seconds, bearing)
  }

  /**
   * The face looks at the reader. While the head rolls over its back it looks
   * up as well, so its eyes stay in view as long as they can.
   */
  private get gaze() {
    const over = Math.max(0, Math.cos(this.headRoll))
    const { thrown } = this.chewing
    return {
      yaw: (this.yaw + thrown.yaw) * Math.sin(this.headRoll),
      nod: this.nod + thrown.nod + this.lift * over + this.headThrownBack,
    }
  }

  /** Like a crocodile he throws his head back to open wide. */
  private throwHeadBack(seconds: number) {
    const wanted = THROWS_BACK * rise(0.35, GAPE, this.jaw)
    const most = FASTEST_THROW * seconds
    this.headThrownBack += clamp(wanted - this.headThrownBack, -most, most)
  }

  shift(dx: number, dy: number) {
    this.x += dx
    this.y += dy
    for (const step of this.flownTrack) {
      step.x += dx
      step.y += dy
    }
    this.animalBody.shift(dx, dy)
  }

  /**
   * The course that leads to a spot. A spot inside the smallest circle cannot
   * be reached by turning, so it flies on until there is room.
   */
  toward(x: number, y: number): number {
    const { heading, radius } = this
    const way = Math.atan2(y - this.y, x - this.x)
    const side = Math.sign(turnBetween(heading, way)) || 1
    const cx = this.x - Math.sin(heading) * radius * side
    const cy = this.y + Math.cos(heading) * radius * side
    return Math.hypot(x - cx, y - cy) < radius * 0.92 ? heading : way
  }

  /** Where the jaws are, on the page. */
  get jawTips(): { x: number; y: number } {
    const [x, y] = this.animalBody.head.frame.at
    const { ahead, unit } = this.animalBody.head.frame
    return { x: x + ahead[0] * unit * 1.5, y: y + ahead[1] * unit * 1.5 }
  }

  /** Between the open jaws, where the teeth meet. */
  get betweenJaws(): { x: number; y: number } {
    const [x, y] = this.animalBody.head.frame.at
    const { ahead, up, unit } = this.animalBody.head.frame
    return {
      x: x + (ahead[0] * 1.35 - up[0] * 1.32) * unit,
      y: y + (ahead[1] * 1.35 - up[1] * 1.32) * unit,
    }
  }

  get spot(): Vec3 {
    return [this.x, this.y, this.z]
  }
}

const stepBetween = (
  a: SpinePoint,
  b: SpinePoint,
  t: number,
  turns: number
): TrackPoint => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  z: mix(a.z, b.z, t),
  roll: mix(a.roll, b.roll, t) - turns,
  perspective: mix(a.perspective, b.perspective, t),
})

const blendStep = (
  a: TrackPoint,
  b: TrackPoint,
  share: number
): TrackPoint => ({
  x: mix(a.x, b.x, share),
  y: mix(a.y, b.y, share),
  z: mix(a.z, b.z, share),
  roll: mix(a.roll, b.roll, share),
  perspective: mix(a.perspective, b.perspective, share),
})

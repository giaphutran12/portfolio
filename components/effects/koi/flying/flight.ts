import {
  type AnimalBody,
  type Bearing,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import {
  FASTEST_TURN,
  type FlightCourse,
  stepFlight,
} from '@/components/effects/koi/motion/flight-motion'
import type { SmoothPath } from '@/components/effects/koi/motion/smooth-path'
import {
  easeToward,
  springSpeed,
  stepToward,
} from '@/components/effects/koi/shared/easing'
import {
  clamp,
  mix,
  type Point,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import { makeDice, Wander } from '@/components/effects/koi/shared/random'
import type { Vec3 } from '@/components/effects/koi/shared/vectors'
import { BodyCrossing, heightOver } from './body-crossing'
import { bendLead, DragonHead, danceRollToward } from './dragon-head'
import { FlownTrack, STRIDE_PX, type TrackPoint } from './flown-track'

export { DANCE_ROLL, FASTEST_FACE } from './dragon-head'

const LOOK_PX = 14
/** Quickest it rolls over its back to the other side. */
const FASTEST_ROLL = 2.2
const UPRIGHT = 1.42
/** In a dive the page flies past, and it may turn as quickly as this. */
export const DIVE_TURN = 13
/** The body evens out what the head did over so many units, to either side. */
const HEAVY = 3.4
/** The tightest bend of a dive, in half widths of its body. */
const DIVE_BEND = 5
/** The tail swings so far in the fastest dive, in units of the body. */
const WHIP = 1.2
/** The neck takes up the difference between head and body over this share. */
const NECK = 0.2
const SECONDS_TO_FLY_FREELY = 2.6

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

/** How much smaller the far end of the body looks when it flies. */
const flyingPerspective = (share: number) => mix(1, 0.36, rise(0.04, 1, share))

/**
 * The dragon in the air. The neck flies, and the whole body lies where it flew.
 * Outside of the dance it never flips: it turns only so fast, always the shorter
 * way, and it rolls to its other side slowly, over its back.
 */
export class Flight {
  readonly animalBody: AnimalBody
  private readonly head = new DragonHead()
  readonly chewing = this.head.chewing
  private readonly flownTrack = new FlownTrack()
  x = 0
  y = 0
  z = 0
  private readonly crossing = new BodyCrossing()
  heading = 0
  turnSpeed = 0
  speed = 200
  roll = UPRIGHT
  private rollSpeed = 0
  /** 1 when it flies left with its back up, -1 to the right. */
  backSide = 1
  private secondsOnWrongSide = 0
  /** Which way it turns when the goal is right behind it. */
  private chosenTurnSide = 0
  private clock = 0
  private readonly waver: Wander
  /** 1 while the thin end of the tail is kept from folding. */
  private tailTipBlend = 0
  /** 0 the sizes it had on the rail, 1 those of free flight. */
  flightBlend = 1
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

  constructor(animalBody: AnimalBody) {
    this.animalBody = animalBody
    this.waver = new Wander(makeDice(animalBody.seed + 0.77), 0.5, 2.4)
  }

  /** Flies on from the line it lies on right now, head first. */
  begin(speed: number, heading?: number) {
    const { spine, head } = this.animalBody
    const [neck, second] = spine
    if (!(neck && second)) return
    const turns = Math.round(neck.roll / (Math.PI * 2)) * Math.PI * 2
    this.flownTrack.begin(spine, turns)
    this.x = neck.x
    this.y = neck.y
    this.z = neck.z
    this.crossing.begin()
    this.heading = heading ?? Math.atan2(neck.y - second.y, neck.x - second.x)
    this.turnSpeed = 0
    this.speed = speed
    this.roll = neck.roll - turns
    this.rollSpeed = 0
    this.head.begin(this.roll, head)
    this.chosenTurnSide = 0
    this.backSide = this.roll >= 0 ? 1 : -1
    this.secondsOnWrongSide = 0
    this.flightBlend = 0
    this.flightSizeBlend = 0
    this.animalBody.lump = null
  }

  /** A whole body laid out behind a spot, for an entrance from out of view. */
  enter(x: number, y: number, heading: number, speed: number) {
    const { animalBody } = this
    const roll = (Math.cos(heading) <= 0 ? 1 : -1) * UPRIGHT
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
    this.flightSizeBlend = 1
    this.diveBlend = 0
    this.tailWhip = 0
    animalBody.settle()
  }

  // ------------------------------------------------------------ ways to fly

  step(seconds: number, course: FlightCourse) {
    const { nimble = 1 } = course
    this.clock += seconds
    const wish = course.heading + this.swayOf(seconds, course)
    stepFlight(this, seconds, {
      off: course.turnToMake ?? this.turnTo(wish),
      speed: course.speed,
      radius: Math.max(course.radius ?? 0, this.radiusWhen(nimble)),
      nimble,
    })
    this.z = easeToward(this.z, 0, 1.4, seconds)
    this.leaveDive(seconds)
    this.finishTick(seconds, course)
  }

  /**
   * One tick of a dive. It is far quicker than `step` and has no whims, but the
   * body still runs through every place where the head has been.
   */
  flyDive(seconds: number, course: DiveCourse) {
    const { speed, eager, acceleration, stretch, jaw } = course
    this.clock += seconds
    this.speed = stepToward(
      this.speed,
      easeToward(this.speed, speed, eager, seconds),
      seconds * acceleration
    )
    this.z = easeToward(this.z, 0, 6, seconds)
    this.diveBlend = easeToward(this.diveBlend, stretch, 14, seconds)
    this.tailWhip = easeToward(this.tailWhip, stretch, 3.5, seconds)
    /** In one tick it may fly 150 pixels, and the body wants a round bend. */
    const parts = Math.ceil((this.speed * seconds) / STRIDE_PX)
    for (let i = 0; i < parts; i++) this.flyPartOfDive(seconds / parts, course)
    /** A stretched dive looks straight ahead, or a quick reversal turns the head twice. */
    const lead = stretch ? 0 : bendLead(this.turnSpeed)
    this.head.lead = easeToward(this.head.lead, lead, 10, seconds)
    this.moveHead(seconds, { jaw })
  }

  startPath() {
    this.riddenPx = 0
  }

  /** Follows a designed path at its own speed. Returns the share behind it. */
  follow(
    seconds: number,
    path: SmoothPath,
    {
      speed,
      nimble,
      eager,
      ...course
    }: Partial<FlightCourse> & {
      speed: number
      nimble: number
      eager: number
    }
  ): number {
    this.clock += seconds
    this.leaveDive(seconds)
    const ahead = path.turnAt(this.riddenPx, LOOK_PX * 2)
    const slowest =
      (FASTEST_TURN * nimble * LOOK_PX * 2) / Math.max(1e-3, ahead)
    const wanted = easeToward(this.speed, speed, eager, seconds)
    this.speed = Math.min(wanted, slowest)
    this.riddenPx += this.speed * seconds
    const at = path.at(this.riddenPx)
    const next = path.at(this.riddenPx + LOOK_PX)
    const before = path.at(this.riddenPx - LOOK_PX)
    this.x = at[0]
    this.y = at[1]
    this.z = at[2]
    const way = Math.atan2(next[1] - before[1], next[0] - before[0])
    const turn = turnBetween(this.heading, way) * Math.min(1, seconds * 40)
    this.heading += turn
    this.turnSpeed += (turn / seconds - this.turnSpeed) * 0.2
    this.finishTick(seconds, course)
    return this.riddenPx / path.length
  }

  private finishTick(seconds: number, course: Partial<FlightCourse>) {
    this.head.lead = bendLead(this.turnSpeed)
    this.moveHead(seconds, course)
    this.riseOverBody(seconds)
    this.extendTrack(this.speed * seconds)
  }

  private leaveDive(seconds: number) {
    this.diveBlend = easeToward(this.diveBlend, 0, 5, seconds)
    this.tailWhip = easeToward(this.tailWhip, 0, 5, seconds)
  }

  // ---------------------------------------------------------------- turning

  /** Smallest circle it can fly, in pixels. */
  get radius() {
    return this.radiusWhen(1)
  }

  radiusWhen(nimble: number) {
    const least = Math.max(80, this.animalBody.halfAt(0.1) * 2.6)
    return Math.max(least, this.speed / (FASTEST_TURN * nimble))
  }

  /** The tightest bend of a dive, in pixels. */
  get tightest() {
    return Math.max(85, this.animalBody.halfAt(0.1) * DIVE_BEND)
  }

  private swayOf(seconds: number, { steady = 0 }: FlightCourse): number {
    const waver = this.waver.step(seconds) * 0.2
    const pace = mix(1.3, 2, clamp(this.speed / 900))
    return (waver + Math.sin(this.clock * pace) * 0.26) * (1 - steady)
  }

  private turnTo(wish: number): number {
    const off = turnBetween(this.heading, wish)
    const isTurning = Math.abs(this.turnSpeed) > 0.1
    const side = Math.sign(isTurning ? this.turnSpeed : off)
    return this.keepTurnSide(off, { behind: 2.5, side })
  }

  /** The shorter way, and the same way until it is done. */
  private keepTurnSide(
    off: number,
    { behind, side }: { behind: number; side: number }
  ): number {
    if (Math.abs(off) <= behind) {
      this.chosenTurnSide = 0
      return off
    }
    this.chosenTurnSide ||= side
    return Math.sign(off) === this.chosenTurnSide
      ? off
      : off + this.chosenTurnSide * Math.PI * 2
  }

  private flyPartOfDive(
    seconds: number,
    { heading, nimble, keen, side }: DiveCourse
  ) {
    const shorter = turnBetween(this.heading, heading)
    const off = this.keepTurnSide(shorter, { behind: 2, side })
    const fastest = Math.min(nimble, this.speed / this.tightest)
    const wanted = clamp(off * keen, -fastest, fastest)
    this.turnSpeed = stepToward(this.turnSpeed, wanted, nimble * seconds * 11)
    this.heading += this.turnSpeed * seconds
    this.x += Math.cos(this.heading) * this.speed * seconds
    this.y += Math.sin(this.heading) * this.speed * seconds
    this.extendTrack(this.speed * seconds)
  }

  // ------------------------------------------------------ rolling and rising

  /** Rolls body and head, and turns the face to where it looks. */
  private moveHead(seconds: number, course: Partial<FlightCourse>) {
    if (course.roll === undefined) this.rollUpright(seconds)
    else this.rollWithDance(seconds, course.roll)
    const lump = this.head.step(seconds, this, course)
    if (lump !== undefined) this.animalBody.lump = lump
    this.head.strike(seconds, this.animalBody.unit, this.freeSide)
    this.leaveFallPath(seconds)
  }

  private get throatPx(): number {
    return (this.animalBody.length * NECK) / 3
  }

  /** How far his neck bends right behind the head, to the right above 0. */
  private get neckBend(): number {
    return turnBetween(this.wayAt(this.throatPx), this.heading)
  }

  /** The outer side of the bend his neck lies in, else that of his back. */
  private get freeSide(): number {
    const { neckBend } = this
    return Math.abs(neckBend) > 0.5 ? -Math.sign(neckBend) : this.backSide
  }

  /** Into a bend the neck goes no farther than there is room, or it would fold. */
  private get neckAsidePx(): number {
    const { neckBend, head } = this
    const roomPx = (this.throatPx / Math.max(0.01, Math.abs(neckBend))) * 0.5
    return neckBend > 0
      ? Math.min(head.neckAsidePx, roomPx)
      : Math.max(head.neckAsidePx, -roomPx)
  }

  private leaveFallPath(seconds: number) {
    const by = seconds / SECONDS_TO_FLY_FREELY
    const { isGoingHome, isOnFallPath } = this
    this.flightBlend = clamp(this.flightBlend + (isGoingHome ? -by : by))
    this.flightSizeBlend = isGoingHome ? 0 : clamp(this.flightSizeBlend + by)
    /** On the rail again the tail takes back the curl it has there. */
    this.tailTipBlend = clamp(
      this.tailTipBlend + (isOnFallPath ? -seconds / 0.7 : seconds / 1.5)
    )
  }

  /** The shorter way to the roll of the dance, and never more than one turn. */
  private rollWithDance(seconds: number, wanted: number) {
    const nearest = this.roll + turnBetween(this.roll, wanted)
    this.roll = danceRollToward(this.roll, nearest, seconds)
    this.rollSpeed = 0
    this.backSide = Math.sign(Math.sin(wanted)) || 1
    if (Math.abs(this.roll) < Math.PI) return
    const turn = -Math.sign(this.roll) * Math.PI * 2
    this.roll += turn
    this.head.roll += turn
    this.flownTrack.shiftRoll(turn)
  }

  /** Back up: it rolls over slowly when it has flown the other way a while. */
  private rollUpright(seconds: number) {
    this.chooseBackSide(seconds)
    const lean = clamp(this.turnSpeed * 0.12, -0.25, 0.25)
    const wanted = this.backSide * UPRIGHT + lean
    const speed = springSpeed(wanted - this.roll, this.rollSpeed, 9, seconds)
    this.rollSpeed = clamp(speed, -FASTEST_ROLL, FASTEST_ROLL)
    this.roll += this.rollSpeed * seconds
  }

  private chooseBackSide(seconds: number) {
    const across = -Math.cos(this.heading)
    const side = Math.sign(across)
    const isWrong = side !== this.backSide && Math.abs(across) > 0.3
    this.secondsOnWrongSide = isWrong ? this.secondsOnWrongSide + seconds : 0
    if (this.secondsOnWrongSide <= 0.1) return
    this.backSide = side
    this.secondsOnWrongSide = 0
  }

  /** The track home has its own depth, and its loops are clear of each other. */
  private riseOverBody(seconds: number) {
    const { isOnFallPath, flownTrack, animalBody, z } = this
    const wanted = isOnFallPath
      ? 0
      : Math.max(
          0,
          heightOver(this, flownTrack.points, animalBody, this.neckAsidePx) - z
        )
    this.crossing.rise(seconds, wanted, isOnFallPath)
    if (!this.isGoingHome) this.sinkAsOne(seconds)
  }

  /** Loop over loop he would climb for ever, so all of him sinks together. */
  private sinkAsOne(seconds: number) {
    const { flownTrack, crossing, animalBody } = this
    const lowest = Math.min(
      crossing.height,
      flownTrack.lowestWithin(animalBody.length)
    )
    if (lowest <= 0) return
    const by = lowest * Math.min(1, seconds * 3)
    crossing.height -= by
    flownTrack.shiftHeight(-by)
  }

  // --------------------------------------------------------------- way home

  /** Starts along the way home, where `scale` is the size of the animal. */
  startWayHome(scale: number) {
    this.startPath()
    this.flownTrack.takePerspectiveOf(this.animalBody.spine, this.spans)
    this.isGoingHome = true
    this.flightSizeBlend = 0
    this.resize(scale)
  }

  forgetWayHome() {
    this.isGoingHome = false
    this.isOnFallPath = false
    this.perspectiveNow = 1
  }

  /** Off again before it was home. Nothing changes its size at once. */
  leaveWayHome() {
    this.resize(this.animalBody.scale * this.perspectiveHere)
    this.forgetWayHome()
  }

  get perspectiveHere() {
    return this.flownTrack.points[0]?.perspective ?? 1
  }

  /** Another scale, and nothing looks any bigger or smaller for it. */
  private resize(scale: number) {
    this.flownTrack.scalePerspective(this.animalBody.scale / scale)
    this.animalBody.scale = scale
  }

  // --------------------------------------------------- the body on its track

  private extendTrack(far: number) {
    const { x, y, roll, perspectiveNow: perspective } = this
    const z = this.z + this.crossing.height
    this.flownTrack.extend({ x, y, z, roll, perspective }, far)
  }

  /**
   * The body has weight. It does not run through every dart of the head, but
   * cuts the corners, and the more so the farther back it is.
   */
  private bodyAt(far: number): TrackPoint {
    const reachPx =
      Math.min(far * 0.4, this.animalBody.unit * HEAVY) *
      this.flightBlend *
      (1 - this.diveBlend)
    return this.flownTrack.smoothedAt(far, reachPx)
  }

  private wayAt(far: number): number {
    const here = this.bodyAt(far)
    const back = this.bodyAt(far + 9)
    return Math.atan2(here.y - back.y, here.x - back.x)
  }

  pose(seconds: number) {
    this.layBody()
    this.animalBody.easeTip(this.tailTipBlend)
    this.animalBody.follow(seconds, this.bearing)
  }

  /** The whole body lies where the neck flew. */
  private layBody() {
    const { animalBody, flownTrack, spans } = this
    const gap = animalBody.length / (SPINE_POINTS - 1)
    let far = 0
    let last = flownTrack.at(0)
    /** Cut corners are shorter: so much more of the track goes into the body. */
    let taken = 1
    let step = 0
    for (const [i, spot] of animalBody.spine.entries()) {
      const share = i / (SPINE_POINTS - 1)
      const perspective = this.perspectiveOf(last, share)
      if (i > 0) {
        const there = flownTrack.at(far + gap * perspective)
        step = (gap * (perspective + this.perspectiveOf(there, share))) / 2
        far += step * taken
      }
      spans[i] = far
      const here = this.bodyAt(far)
      const made = Math.hypot(here.x - last.x, here.y - last.y)
      if (made > 0) taken = clamp((taken * step) / made, 1, 1.4)
      const way = this.wayAt(far)
      const aside = this.asideAt(far, share, perspective)
      spot.x = here.x + Math.sin(way) * aside
      spot.y = here.y - Math.cos(way) * aside
      spot.z = here.z - share * 60 * this.flightBlend
      spot.roll =
        here.roll + (this.head.roll - this.roll) * rise(NECK, 0, share)
      spot.perspective = perspective
      spot.faded = 0
      last = here
    }
  }

  private perspectiveOf(place: TrackPoint, share: number): number {
    return mix(
      place.perspective,
      flyingPerspective(share),
      this.flightSizeBlend
    )
  }

  /** A slow wave runs down the body, a dive whips the tail, the neck aims. */
  private asideAt(far: number, share: number, perspective: number): number {
    const { clock, flightBlend, diveBlend, tailWhip } = this
    const { unit } = this.animalBody
    const wave =
      Math.sin(far / (unit * 2.6) - clock * 2.4) *
      unit *
      0.8 *
      flightBlend *
      (1 - diveBlend) *
      rise(0.03, 1, share)
    const whip =
      Math.sin(far / (unit * 6) - clock * 11) *
      unit *
      WHIP *
      tailWhip *
      perspective *
      share ** 1.5
    return wave + whip - this.neckAsidePx * rise(NECK, 0, share)
  }

  private get bearing(): Bearing {
    const { head, speed } = this
    return {
      heading: this.heading + head.lead,
      lift: 0,
      jaw: head.jaw,
      spread: 0.4,
      steer: 0,
      pace: clamp(0.3 + Math.abs(this.turnSpeed) * 0.25 + speed / 2400),
      rush: clamp(speed / 1000, 0.25, 1),
      tuck: this.diveBlend,
      wind: 1,
      look: head.gaze,
    }
  }

  shift(dx: number, dy: number) {
    this.x += dx
    this.y += dy
    this.flownTrack.shift(dx, dy)
    this.animalBody.shift(dx, dy)
  }

  // --------------------------------------------------------------- his jaws

  /** Where the jaws are, on the page. */
  get jawTips(): Point {
    return this.beforeHead(1.5, 0)
  }

  get upperJawLift() {
    return this.head.upperJawLift
  }

  /** Between the open jaws, where the teeth meet. */
  get betweenJaws(): Point {
    return this.beforeHead(1.35, 1.32)
  }

  /** Where the food lies that he holds: in his teeth, or tossed up before them. */
  get held(): Point {
    return this.beforeHead(1.35 + this.chewing.ahead, 1.32)
  }

  private beforeHead(aheadUnits: number, belowUnits: number): Point {
    const { at, ahead, up, unit } = this.animalBody.head.frame
    return {
      x: at[0] + (ahead[0] * aheadUnits - up[0] * belowUnits) * unit,
      y: at[1] + (ahead[1] * aheadUnits - up[1] * belowUnits) * unit,
    }
  }

  get spot(): Vec3 {
    return [this.x, this.y, this.z]
  }
}

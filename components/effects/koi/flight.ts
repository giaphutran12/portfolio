import type { Vec3 } from './beast/vectors'
import { type Bearing, type Figure, SAMPLES, type Sample } from './figure'
import { clamp, mix, rise, turnBetween } from './numbers'
import { heightOver } from './over'
import { type Dice, makeDice, Wander } from './random'
import type { Ride } from './ride'

/** One place the head has been. The body comes through the same place. */
interface Step {
  x: number
  y: number
  z: number
  roll: number
  near: number
}

const STRIDE = 6
const LOOK = 14
const MEMORY = 1400
/** Quickest it ever turns, in radians a second. 2.4 degrees a picture. */
export const FASTEST_TURN = 2.5
/** Quickest it rolls over its back to the other side. */
export const FASTEST_ROLL = 2.2
const UPRIGHT = 1.42
/** In a dive the page flies past, and it may turn as quickly as this. */
export const DIVE_TURN = 13
/** The track of a dive is laid in pieces of so many pixels. */
const FINE = 12
/** The tightest bend of a dive, in half widths of its body. */
const DIVE_BEND = 3.4
/** The tail swings so far in the fastest dive, in units of the body. */
const WHIP = 1.2

export interface Course {
  /** Where it wants to go, as a heading on the page. */
  heading: number
  /** Speed it settles at in level flight. */
  speed: number
  jaw?: number
  /** Air pushed by hand, pixels a second squared, along its course. */
  drive?: number
  /** Where it looks, on the page. */
  look?: { x: number; y: number }
  /** 1 when that is food within reach: then the whole face turns to it. */
  hungry?: number
  /** The turn still to make, when it must go round on one side. */
  off?: number
  /** The circle it turns on, in pixels, if not the smallest. */
  radius?: number
  /** 1 keeps to the course exactly, 0 sways about it. */
  steady?: number
}

/** What a dive asks for in one tick. */
export interface Plunge {
  heading: number
  speed: number
  /** Quickest turn, in radians a second. */
  nimble: number
  /** How firmly it turns onto its heading. */
  keen: number
  /** How fast it reaches its speed, a second. */
  eager: number
  /** 0 as in usual flight, 1 stretched out, legs back, tail whipping. */
  stretch: number
  /** The side to turn to when the way leads right back: -1 or 1. */
  side: number
  jaw: number
}

/** Where something flies, and how. */
export interface Motion {
  x: number
  y: number
  heading: number
  spin: number
  speed: number
}

/**
 * One moment of flight: it has weight, so it leans into a turn and builds up
 * speed. Used to fly, and to think ahead about how a flight would go.
 */
export function fly(
  motion: Motion,
  seconds: number,
  {
    off,
    speed,
    radius,
    drive = 0,
  }: { off: number; speed: number; radius: number; drive?: number }
) {
  const fastest = Math.min(FASTEST_TURN, motion.speed / radius)
  const wanted = clamp(off * 2.8, -fastest, fastest)
  const slew = FASTEST_TURN * seconds * 3.6
  motion.spin += clamp(wanted - motion.spin, -slew, slew)
  motion.heading += motion.spin * seconds
  const push = clamp((speed - motion.speed) * 1.9, -1100, 1500) + drive
  motion.speed = clamp(motion.speed + push * seconds, 90, 2600)
  motion.x += Math.cos(motion.heading) * motion.speed * seconds
  motion.y += Math.sin(motion.heading) * motion.speed * seconds
}

/**
 * How the head is held in the air, so that the reader sees a face: turned
 * toward them, a little up, the jaw open. `roll` is a view from the side.
 */
const FACE = { roll: 1.62, yaw: 0.5, nod: 0.3, lift: 0.98, jaw: 0.3 } as const
/** How wide the jaws go for something big. */
export const GAPE = 1.45
/**
 * He eats like a crocodile. The jaws slam on it and hold it, he shakes it, he
 * throws his head back and tosses it in, and they shut. Seconds from the catch.
 */
const GRIP = { shut: 0.08, wide: 0.42 } as const
const SHAKE = { from: 0.1, to: 0.62, each: 0.3, far: 0.36 } as const
const TOSS = { from: 0.62, to: 0.94, up: 0.5, far: 0.8 } as const
/** It lies so far behind the tips of his teeth, in units of the head. */
const DEEP = 0.25
/** From here on the jaws are shut and it is gone. */
export const JAWS_CLOSE = 0.96
/** With the catch he leaps, so many units of his body high. */
const LEAP = { lasts: 0.85, high: 1.7 } as const
const FASTEST_LEAP = 8
/** Radians a second, and shares of wide open a second. */
const FASTEST_THROW = 7.8
const FASTEST_JAW = 16
/** Two bites follow, and then a lump runs down the throat. */
const CHEWS = { from: 1.12, each: 0.25, wide: 0.42 } as const
const GULP = { from: 1.3, lasts: 1.1, start: 0.02, end: 0.26 } as const
const MEAL = GULP.from + GULP.lasts

/** 0 at both ends, 1 in the middle, and soft all the way. */
const swell = (time: number, from: number, to: number) =>
  Math.sin(clamp((time - from) / (to - from)) * Math.PI) ** 2

/** How wide the jaws stand so long after the catch. */
function chewing(time: number): number {
  if (time < TOSS.from) return mix(GRIP.wide, GAPE, rise(GRIP.shut, 0, time))
  if (time < JAWS_CLOSE) {
    const open = rise(TOSS.from, TOSS.from + 0.12, time)
    const shut = rise(JAWS_CLOSE - 0.02, JAWS_CLOSE - 0.1, time)
    return Math.min(mix(GRIP.wide, GAPE, open), GAPE * shut)
  }
  const bite = (time - CHEWS.from) / CHEWS.each
  if (bite < 0 || bite > 2) return 0
  return CHEWS.wide * Math.sin((bite % 1) * Math.PI) ** 2 * (bite < 1 ? 1 : 0.6)
}

/** The head rolls over faster than the body: nobody looks at its top for long. */
export const FASTEST_FACE = 3.5
const FACE_PULL = 60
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
const airNear = (share: number) => mix(1, 0.36, rise(0.04, 1, share))

/**
 * The dragon in the air. The head flies, and the whole body runs through the
 * same track. It never flips: it turns only so fast, always the shorter way,
 * and it rolls to its other side slowly, over its back.
 */
export class Flight {
  readonly figure: Figure
  private track: Step[] = []
  /** Distance flown since the last written step. */
  private since = 0
  x = 0
  y = 0
  z = 0
  /** How far it has risen, and how fast, to roll over its own body. */
  private over = 0
  private rising = 0
  heading = 0
  spin = 0
  speed = 200
  roll = UPRIGHT
  private rolling = 0
  /** The roll of the head itself, ahead of the body. */
  face = UPRIGHT
  private facing = 0
  /** 1 when it flies left with its back up, -1 to the right. */
  private flank = 1
  private flankAge = 0
  /** Which way it turns when the goal is right behind it. */
  private turning = 0
  private clock = 0
  private waver: Wander
  private dice: Dice
  private jaw = 0
  /** 1 while the thin end of the tail is kept from folding. */
  private eased = 0
  /** Seconds since it caught something, or null. */
  private meal: number | null = null
  /** How far the leap has carried him from his way, in pixels. */
  private leapt = 0
  /** 0 when more food waits: then he keeps to his way. */
  private leaps = 1
  /** How fast the neck shall reach to the right of its way, and how fast it does. */
  strike = 0
  private reaching = 0
  private readonly thrown = { yaw: 0, nod: 0 }
  private yaw = 0
  private nod = 0
  private lift = 0
  /** 0 the sizes it had on the rail, 1 those of free flight. */
  airy = 1
  /** The same for its sizes alone. Homeward they belong to the places it passes. */
  private sized = 1
  /** How far back on the track each sample of the body lies. */
  private readonly spans = new Float64Array(SAMPLES)
  /** On its way back to the rail: it takes the sizes from there again. */
  isHoming = false
  /** The end of the way home, along the rail itself. */
  isOnRail = false
  nearNow = 1
  private ridden = 0
  /** How far it is stretched out for a dive, 0 to 1. */
  stretch = 0
  /** How much the tail swings. It waits until the body is straight. */
  private whip = 0

  constructor(figure: Figure) {
    this.figure = figure
    this.dice = makeDice(figure.seed + 0.77)
    this.waver = new Wander(this.dice, 0.5, 2.4)
  }

  /** Flies on from the line it lies on right now, head first. */
  begin(speed: number, heading?: number) {
    const { line } = this.figure
    const [neck, second] = line
    if (!(neck && second)) return
    const turns = Math.round(neck.roll / (Math.PI * 2)) * Math.PI * 2
    const track: Step[] = []
    let far = 0
    let next = 0
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]
      const b = line[i]
      if (!(a && b)) continue
      const gap = Math.hypot(b.x - a.x, b.y - a.y)
      while (next <= far + gap && gap > 0) {
        track.push(stepBetween(a, b, (next - far) / gap, turns))
        next += STRIDE
      }
      far += gap
    }
    this.track = track
    this.x = neck.x
    this.y = neck.y
    this.z = neck.z
    this.over = 0
    this.rising = 0
    this.heading = heading ?? Math.atan2(neck.y - second.y, neck.x - second.x)
    this.speed = speed
    this.roll = neck.roll - turns
    this.rolling = 0
    this.face = this.roll
    this.facing = 0
    this.yaw = this.figure.head.yaw / (Math.sin(this.face) || 1)
    this.nod = this.figure.head.nod
    this.lift = 0
    this.spin = 0
    this.since = 0
    this.turning = 0
    this.flank = this.roll >= 0 ? 1 : -1
    this.flankAge = 0
    this.airy = 0
    this.sized = 0
    this.jaw = this.figure.head.jaw
    this.meal = null
    this.leapt = 0
    this.reaching = 0
    this.thrown.yaw = 0
    this.thrown.nod = 0
    this.figure.lump = null
  }

  /** A whole body laid out behind a spot, for an entrance from out of view. */
  enter(x: number, y: number, heading: number, speed: number) {
    const { figure } = this
    this.flank = Math.cos(heading) <= 0 ? 1 : -1
    const roll = this.flank * UPRIGHT
    for (const [i, spot] of figure.line.entries()) {
      const share = i / (SAMPLES - 1)
      const far = share * figure.length * 0.7
      const bend = Math.sin(far / 230) * 46 * rise(0, 300, far)
      spot.x = x - Math.cos(heading) * far - Math.sin(heading) * bend
      spot.y = y - Math.sin(heading) * far + Math.cos(heading) * bend
      spot.z = 0
      spot.roll = roll
      spot.near = airNear(share)
      spot.lost = 0
    }
    this.begin(speed, heading)
    this.airy = 1
    this.sized = 1
    this.stretch = 0
    this.whip = 0
    figure.settle()
  }

  /** Smallest circle it can fly, in pixels. */
  get radius() {
    const least = Math.max(80, this.figure.halfAt(0.1) * 2.6)
    return Math.max(least, this.speed / FASTEST_TURN)
  }

  /** The turn it needs, always the shorter way, and the same way until it is done. */
  private turnTo(wish: number): number {
    let off = turnBetween(this.heading, wish)
    if (Math.abs(off) > 2.5) {
      this.turning ||= Math.sign(Math.abs(this.spin) > 0.1 ? this.spin : off)
      if (Math.sign(off) !== this.turning) off += this.turning * Math.PI * 2
    } else this.turning = 0
    return off
  }

  step(seconds: number, course: Course) {
    this.clock += seconds
    const loose = 1 - (course.steady ?? 0)
    const waver = this.waver.step(seconds) * 0.2
    const wave =
      Math.sin(this.clock * mix(1.3, 2, clamp(this.speed / 900))) * 0.26
    const sway = (waver + wave) * loose
    fly(this, seconds, {
      off: course.off ?? this.turnTo(course.heading + sway),
      speed: course.speed,
      radius: Math.max(course.radius ?? 0, this.radius),
      drive: course.drive ?? 0,
    })
    this.z += (0 - this.z) * Math.min(1, seconds * 1.4)
    this.relax(seconds)
    this.ending(seconds, course)
  }

  /**
   * One tick of a dive. It is far quicker than `step` and has no whims, but the
   * body still runs through every place where the head has been.
   */
  plunge(
    seconds: number,
    { heading, speed, nimble, keen, eager, stretch, side, jaw }: Plunge
  ) {
    this.clock += seconds
    this.speed += (speed - this.speed) * Math.min(1, seconds * eager)
    this.z += (0 - this.z) * Math.min(1, seconds * 6)
    this.stretch += (stretch - this.stretch) * Math.min(1, seconds * 14)
    this.whip += (stretch - this.whip) * Math.min(1, seconds * 3.5)
    /** In one tick it may fly 150 pixels, and the body wants a round bend. */
    const parts = Math.ceil((this.speed * seconds) / FINE)
    const part = seconds / parts
    for (let i = 0; i < parts; i++) {
      this.veer(part, { heading, nimble, keen, side })
      this.x += Math.cos(this.heading) * this.speed * part
      this.y += Math.sin(this.heading) * this.speed * part
      this.remember(this.speed * part)
    }
    this.settleFace(seconds, { jaw })
    this.leap(seconds)
  }

  /** Turns quickly, by the shorter side, or by `side` when it is right behind. */
  private veer(
    seconds: number,
    {
      heading,
      nimble,
      keen,
      side,
    }: Pick<Plunge, 'heading' | 'nimble' | 'keen' | 'side'>
  ) {
    let off = turnBetween(this.heading, heading)
    if (Math.abs(off) > 2) {
      this.turning ||= side
      if (Math.sign(off) !== this.turning) off += this.turning * Math.PI * 2
    } else this.turning = 0
    const fastest = Math.min(nimble, this.speed / this.tightest)
    const wanted = clamp(off * keen, -fastest, fastest)
    const slew = nimble * seconds * 14
    this.spin += clamp(wanted - this.spin, -slew, slew)
    this.heading += this.spin * seconds
  }

  /** The tightest bend of a dive, in pixels. */
  get tightest() {
    return Math.max(56, this.figure.halfAt(0.1) * DIVE_BEND)
  }

  private ending(seconds: number, course: Partial<Course>) {
    this.settleFace(seconds, course)
    this.rollOver(seconds)
    const { x, y } = this.leap(seconds)
    this.sideways(seconds)
    this.x += x
    this.y += y
    this.remember(Math.hypot(this.speed * seconds, x, y))
  }

  /** Like a snake: where its way leads over its own body, the head goes higher. */
  private rollOver(seconds: number) {
    const { figure, x, y, heading, spin, speed } = this
    const height = heightOver(
      {
        x,
        y,
        heading,
        spin,
        speed,
        half: Math.max(figure.halfAt(0.1), figure.unit * HEAD),
      },
      this.track,
      {
        stride: STRIDE,
        length: figure.length,
        halfAt: (share) => figure.halfAt(share),
      }
    )
    /** The track home has its own depth, and its loops are clear of each other. */
    const wanted =
      height === null || this.isOnRail ? 0 : Math.max(0, height - this.z)
    const isRising = wanted > this.over
    const free = isRising ? RISE_PULL : SINK_PULL
    const pull = this.isOnRail ? HOME_PULL : free
    this.rising +=
      ((wanted - this.over) * pull - this.rising * 2 * Math.sqrt(pull)) *
      seconds
    this.over += this.rising * seconds
  }

  /** Rolls body and head, and turns the face to where it looks. */
  private settleFace(
    seconds: number,
    { jaw = FACE.jaw, look, hungry = 0 }: Partial<Course>
  ) {
    this.bank(seconds)
    this.jaw +=
      (jaw - this.jaw) * Math.min(1, seconds * (jaw > this.jaw ? 13 : 6))
    this.swallow(seconds, hungry)
    this.throwHead(seconds)
    this.airy = clamp(this.airy + (this.isHoming ? -seconds : seconds) / 2.6)
    /** On the rail again the tail takes back the curl it has there. */
    this.eased = clamp(
      this.eased + (this.isOnRail ? -seconds / 0.7 : seconds / 1.5)
    )
    this.sized = this.isHoming ? 0 : clamp(this.sized + seconds / 2.6)
    const held = this.isHoming ? AT_HOME : FACE
    let yaw: number = held.yaw
    let nod: number = held.nod
    if (look) {
      const off = turnBetween(
        this.heading,
        Math.atan2(look.y - this.y, look.x - this.x)
      )
      const most = 0.25 + 0.55 * hungry
      const by = off * this.flank * mix(0.5, 0.9, hungry)
      if (Math.abs(off) < 1.6) nod += clamp(by, -most, most)
      yaw *= 0.85
    }
    this.yaw += (yaw - this.yaw) * Math.min(1, seconds * 3)
    const nods = (nod - this.nod) * Math.min(1, seconds * mix(3, 11, hungry))
    this.nod += clamp(nods, -FASTEST_NOD * seconds, FASTEST_NOD * seconds)
    const lift = this.isHoming ? 0 : FACE.lift
    this.lift += (lift - this.lift) * Math.min(1, seconds * 3)
  }

  /** It has something between its jaws. They shut, chew and swallow. */
  eat(isMore = false) {
    this.meal = 0
    this.leaps = isMore ? 0 : 1
  }

  /** The neck reaches sideways for the food, just before the jaws shut. */
  private sideways(seconds: number) {
    const { heading } = this
    this.reaching += (this.strike - this.reaching) * Math.min(1, seconds * 12)
    this.strike = 0
    const by = this.reaching * seconds
    this.x -= Math.sin(heading) * by
    this.y += Math.cos(heading) * by
  }

  /** He leaps with what he caught, to the side of his back. */
  private leap(seconds: number): { x: number; y: number } {
    const { meal, leapt, heading, flank, figure } = this
    const high =
      meal === null
        ? 0
        : swell(meal, 0, LEAP.lasts) *
          LEAP.high *
          figure.unit *
          flank *
          this.leaps
    /** Another catch on the way up must not throw him back at once. */
    const most = FASTEST_LEAP * figure.unit * seconds
    const by = clamp(high - leapt, -most, most)
    this.leapt += by
    if (by === 0 || seconds === 0) return { x: 0, y: 0 }
    return { x: -Math.sin(heading) * by, y: Math.cos(heading) * by }
  }

  /** What it does to the head: thrown from side to side, then far back. */
  private throwHead(seconds: number) {
    const { thrown } = this
    const { yaw, nod } = this.throwing
    const most = FASTEST_THROW * seconds
    thrown.yaw += clamp(yaw - thrown.yaw, -most, most)
    thrown.nod += clamp(nod - thrown.nod, -most, most)
  }

  private get throwing(): { yaw: number; nod: number } {
    const { meal } = this
    if (meal === null) return { yaw: 0, nod: 0 }
    const wild = swell(meal, SHAKE.from, SHAKE.to)
    const turn = ((meal - SHAKE.from) / SHAKE.each) * Math.PI * 2
    return {
      yaw: Math.sin(turn) * wild * SHAKE.far,
      nod: swell(meal, TOSS.from - 0.12, TOSS.to + 0.36) * TOSS.up,
    }
  }

  /** Where the food lies that he holds: in his teeth, or tossed up before them. */
  get held(): { x: number; y: number } {
    const { x, y } = this.maw
    const { ahead, unit } = this.figure.head.frame
    const far = swell(this.meal ?? 0, TOSS.from, TOSS.to) * TOSS.far * unit
    return {
      x: x + ahead[0] * (far - DEEP * unit),
      y: y + ahead[1] * (far - DEEP * unit),
    }
  }

  private swallow(seconds: number, hungry: number) {
    if (this.meal === null) return
    this.meal += seconds
    /** The next one is near: he leaves the chewing and opens wide again. */
    if (this.meal < JAWS_CLOSE || hungry < 0.1) {
      const most = FASTEST_JAW * seconds
      this.jaw += clamp(chewing(this.meal) - this.jaw, -most, most)
    }
    const down = (this.meal - GULP.from) / GULP.lasts
    this.figure.lump =
      down > 0 && down < 1
        ? {
            at: mix(GULP.start, GULP.end, down),
            big: Math.min(1, down * 6, (1 - down) * 3),
          }
        : null
    if (this.meal > MEAL) this.meal = null
  }

  private relax(seconds: number) {
    this.stretch -= this.stretch * Math.min(1, seconds * 5)
    this.whip -= this.whip * Math.min(1, seconds * 5)
  }

  /** Starts along the way home, where `scale` is the size of the animal. */
  mount(scale: number) {
    this.ridden = 0
    const { spans, track, figure } = this
    let i = 0
    for (const [k, step] of track.entries()) {
      const far = this.since + (k - 1) * STRIDE
      while (i < SAMPLES - 2 && (spans[i + 1] ?? 0) < far) i++
      const start = spans[i] ?? 0
      const gap = (spans[i + 1] ?? 0) - start
      const share = gap > 0 ? clamp((far - start) / gap) : 0
      const { line } = figure
      step.near = mix(line[i]?.near ?? 1, line[i + 1]?.near ?? 1, share)
    }
    this.isHoming = true
    this.sized = 0
    this.resize(scale)
  }

  /** Off again before it was home. Nothing changes its size at once. */
  dismount() {
    this.isHoming = false
    this.isOnRail = false
    this.resize(this.figure.scale * this.nearHere)
    this.nearNow = 1
  }

  get nearHere() {
    return this.track[0]?.near ?? 1
  }

  /** Another scale, and nothing looks any bigger or smaller for it. */
  private resize(scale: number) {
    const { figure, track } = this
    const by = figure.scale / scale
    for (const step of track) step.near *= by
    figure.scale = scale
  }

  /** Follows a designed path at its own speed. Returns the share behind it. */
  follow(
    seconds: number,
    ride: Ride,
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
    const ahead = ride.turnAt(this.ridden, LOOK * 2)
    const slowest = (FASTEST_TURN * nimble * LOOK * 2) / Math.max(1e-3, ahead)
    const far = Math.min(this.speed, slowest) * seconds
    this.ridden += far
    const at = ride.at(this.ridden)
    const next = ride.at(this.ridden + LOOK)
    const before = ride.at(this.ridden - LOOK)
    this.x = at[0]
    this.y = at[1]
    this.z = at[2]
    const way = Math.atan2(next[1] - before[1], next[0] - before[0])
    const step = turnBetween(this.heading, way) * Math.min(1, seconds * 14)
    this.heading += step
    this.spin += (step / Math.max(seconds, 1e-3) - this.spin) * 0.2
    this.speed = far / Math.max(seconds, 1e-3)
    this.ending(seconds, { jaw })
    return this.ridden / ride.length
  }

  /** Back up: it rolls over slowly when it has flown the other way a while. */
  private bank(seconds: number) {
    const across = -Math.cos(this.heading)
    const isOther = Math.sign(across) !== this.flank && Math.abs(across) > 0.3
    this.flankAge = isOther ? this.flankAge + seconds : 0
    if (this.flankAge > 0.1) {
      this.flank = Math.sign(across)
      this.flankAge = 0
    }
    const lean = clamp(this.spin * 0.12, -0.25, 0.25)
    const pull =
      (this.flank * UPRIGHT + lean - this.roll) * 9 - this.rolling * 6.4
    this.rolling = clamp(
      this.rolling + pull * seconds,
      -FASTEST_ROLL,
      FASTEST_ROLL
    )
    this.roll += this.rolling * seconds
    /** Homeward the head lies as the body does, as on the track. */
    const upright = this.isHoming ? this.roll : this.flank * FACE.roll
    const turn =
      (upright - this.face) * FACE_PULL - this.facing * 2 * Math.sqrt(FACE_PULL)
    this.facing = clamp(
      this.facing + turn * seconds,
      -FASTEST_FACE,
      FASTEST_FACE
    )
    this.face += this.facing * seconds
  }

  /** Notes the way in even strides, so distance along the track is true. */
  private remember(far: number) {
    const { track } = this
    const [head] = track
    if (!head) return
    const { x, y, roll } = this
    const z = this.z + this.over
    const now: Step = {
      x,
      y,
      z,
      roll,
      near: mix(head.near, this.nearNow, 0.06),
    }
    const was = { ...head }
    const start = this.since
    const end = start + far
    for (let at = STRIDE; at <= end; at += STRIDE) {
      const share = far > 0 ? clamp((at - start) / far) : 1
      Object.assign(head, blendStep(was, now, share))
      track.splice(1, 0, { ...head })
    }
    Object.assign(head, now)
    this.since = end % STRIDE
    if (track.length > MEMORY) track.length = MEMORY
  }

  private placeAt(far: number): Step {
    const { track, since } = this
    const [head] = track
    const last = track.at(-1)
    if (!(head && last)) {
      return { x: this.x, y: this.y, z: this.z, roll: 0, near: 1 }
    }
    if (far <= since) {
      return blendStep(head, track[1] ?? head, since > 0 ? far / since : 0)
    }
    const place = (far - since) / STRIDE + 1
    const i = Math.min(track.length - 2, Math.floor(place))
    const from = track[i]
    const to = track[i + 1]
    if (!(from && to)) return last
    return blendStep(from, to, Math.min(1, place - i))
  }

  /** Lays the body along the track. A slow wave runs down it. */
  pose(seconds: number) {
    const { figure, speed, airy, sized, spans, clock, stretch } = this
    const { line, unit } = figure
    const gap = figure.length / (SAMPLES - 1)
    const calm = clamp(1.1 - speed / 1100, 0.2, 1) * airy
    let far = 0
    let last = this.placeAt(0)
    for (const [i, spot] of line.entries()) {
      const share = i / (SAMPLES - 1)
      const near = mix(last.near, airNear(share), sized)
      if (i > 0) {
        const there = this.placeAt(far + gap * near)
        const next = mix(there.near, airNear(share), sized)
        far += (gap * (near + next)) / 2
      }
      spans[i] = far
      const here = this.placeAt(far)
      const next = this.placeAt(far + 9)
      const dx = here.x - next.x
      const dy = here.y - next.y
      const size = Math.hypot(dx, dy) || 1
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
        this.whip *
        near *
        share ** 1.5
      const aside = wave + whip
      spot.x = here.x + (dy / size) * aside
      spot.y = here.y - (dx / size) * aside
      spot.z = here.z - share * 60 * airy
      spot.roll = here.roll + (this.face - this.roll) * rise(NECK, 0, share)
      spot.near = near
      spot.lost = 0
      last = here
    }
    const bearing: Bearing = {
      heading: this.heading + clamp(this.spin * 0.08, -0.2, 0.2),
      lift: 0,
      jaw: this.jaw,
      spread: 0.4,
      steer: 0,
      pace: clamp(0.3 + Math.abs(this.spin) * 0.25 + speed / 2400),
      rush: clamp(speed / 1000, 0.25, 1),
      tuck: stretch,
      wind: 1,
      look: this.gaze,
    }
    figure.easeTip(this.eased)
    figure.follow(seconds, bearing)
  }

  /**
   * The face looks at the reader. While the head rolls over its back it looks
   * up as well, so its eyes stay in view as long as they can.
   */
  private get gaze() {
    const over = Math.max(0, Math.cos(this.face))
    const { thrown } = this
    return {
      yaw: (this.yaw + thrown.yaw) * Math.sin(this.face),
      nod: this.nod + thrown.nod + this.lift * over,
    }
  }

  shift(dx: number, dy: number) {
    this.x += dx
    this.y += dy
    for (const step of this.track) {
      step.x += dx
      step.y += dy
    }
    this.figure.shift(dx, dy)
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
  get mouth(): { x: number; y: number } {
    const [x, y] = this.figure.head.frame.at
    const { ahead, unit } = this.figure.head.frame
    return { x: x + ahead[0] * unit * 1.5, y: y + ahead[1] * unit * 1.5 }
  }

  /** Between the open jaws, where the teeth meet. */
  get maw(): { x: number; y: number } {
    const [x, y] = this.figure.head.frame.at
    const { ahead, up, unit } = this.figure.head.frame
    return {
      x: x + (ahead[0] * 1.35 - up[0] * 1.32) * unit,
      y: y + (ahead[1] * 1.35 - up[1] * 1.32) * unit,
    }
  }

  get spot(): Vec3 {
    return [this.x, this.y, this.z]
  }
}

const stepBetween = (a: Sample, b: Sample, t: number, turns: number): Step => ({
  x: mix(a.x, b.x, t),
  y: mix(a.y, b.y, t),
  z: mix(a.z, b.z, t),
  roll: mix(a.roll, b.roll, t) - turns,
  near: mix(a.near, b.near, t),
})

const blendStep = (a: Step, b: Step, share: number): Step => ({
  x: mix(a.x, b.x, share),
  y: mix(a.y, b.y, share),
  z: mix(a.z, b.z, share),
  roll: mix(a.roll, b.roll, share),
  near: mix(a.near, b.near, share),
})

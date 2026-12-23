import type { Vec3 } from './beast/vectors'
import { type Bearing, type Figure, SAMPLES, type Sample } from './figure'
import { clamp, mix, rise, turnBetween } from './numbers'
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
}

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
  heading = 0
  spin = 0
  speed = 200
  roll = UPRIGHT
  private rolling = 0
  /** 1 when it flies left with its back up, -1 to the right. */
  private flank = 1
  private flankAge = 0
  /** Which way it turns when the goal is right behind it. */
  private turning = 0
  private clock = 0
  private waver: Wander
  private dice: Dice
  private jaw = 0
  private yaw = 0
  private nod = 0
  /** 0 the sizes it had on the rail, 1 those of free flight. */
  airy = 1
  /** On its way back to the rail: it takes the sizes from there again. */
  isHoming = false
  nearNow = 1
  private ridden = 0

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
    this.heading = heading ?? Math.atan2(neck.y - second.y, neck.x - second.x)
    this.speed = speed
    this.roll = neck.roll - turns
    this.rolling = 0
    this.spin = 0
    this.since = 0
    this.turning = 0
    this.flank = this.roll >= 0 ? 1 : -1
    this.flankAge = 0
    this.airy = 0
    this.jaw = this.figure.head.jaw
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
    const waver = this.waver.step(seconds) * 0.2
    const wave =
      Math.sin(this.clock * mix(1.3, 2, clamp(this.speed / 900))) * 0.26
    const off = this.turnTo(course.heading + waver + wave)
    const fastest = Math.min(FASTEST_TURN, this.speed / this.radius)
    const wanted = clamp(off * 2.8, -fastest, fastest)
    const slew = FASTEST_TURN * seconds * 3.6
    this.spin += clamp(wanted - this.spin, -slew, slew)
    this.heading += this.spin * seconds

    const effort = (course.speed - this.speed) * 1.9
    const push = clamp(effort, -1100, 1500) + (course.drive ?? 0)
    this.speed = clamp(this.speed + push * seconds, 90, 2600)
    this.x += Math.cos(this.heading) * this.speed * seconds
    this.y += Math.sin(this.heading) * this.speed * seconds
    this.z += (0 - this.z) * Math.min(1, seconds * 1.4)
    this.ending(seconds, course)
  }

  private ending(seconds: number, { jaw = 0.12, look }: Partial<Course>) {
    this.bank(seconds)
    this.remember(this.speed * seconds)
    this.jaw += (jaw - this.jaw) * Math.min(1, seconds * 6)
    this.airy = clamp(this.airy + (this.isHoming ? -seconds : seconds) / 2.6)
    let yaw = 0.22 * this.flank
    let nod = 0.12
    if (look) {
      const off = turnBetween(
        this.heading,
        Math.atan2(look.y - this.y, look.x - this.x)
      )
      if (Math.abs(off) < 1.6) nod += clamp(off * this.flank, -0.5, 0.5) * 0.7
      yaw *= 0.6
    }
    this.yaw += (yaw - this.yaw) * Math.min(1, seconds * 3)
    this.nod += (nod - this.nod) * Math.min(1, seconds * 3)
  }

  /** Starts along a designed path. */
  mount() {
    this.ridden = 0
  }

  /** Follows a designed path at its own speed. Returns the share behind it. */
  follow(
    seconds: number,
    ride: Ride,
    {
      speed,
      jaw,
      nimble = 1.35,
    }: { speed: number; jaw: number; nimble?: number }
  ): number {
    this.clock += seconds
    this.speed += (speed - this.speed) * Math.min(1, seconds * 3)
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
    const isOther = Math.sign(across) !== this.flank && Math.abs(across) > 0.4
    this.flankAge = isOther ? this.flankAge + seconds : 0
    if (this.flankAge > 0.3) {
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
  }

  /** Notes the way in even strides, so distance along the track is true. */
  private remember(far: number) {
    const { track } = this
    const [head] = track
    if (!head) return
    const { x, y, z, roll } = this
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
    const { figure, speed, airy, clock } = this
    const { line, unit } = figure
    const gap = figure.length / (SAMPLES - 1)
    const calm = clamp(1.1 - speed / 1100, 0.2, 1) * airy
    let far = 0
    let last = this.placeAt(0)
    for (const [i, spot] of line.entries()) {
      const share = i / (SAMPLES - 1)
      const near = mix(last.near, airNear(share), airy)
      if (i > 0) {
        const there = this.placeAt(far + gap * near)
        const next = mix(there.near, airNear(share), airy)
        far += (gap * (near + next)) / 2
      }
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
      spot.x = here.x + (dy / size) * wave
      spot.y = here.y - (dx / size) * wave
      spot.z = here.z - share * 60 * airy
      spot.roll = here.roll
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
      look: { yaw: this.yaw, nod: this.nod },
    }
    figure.follow(seconds, bearing)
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

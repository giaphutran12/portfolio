import { type Bearing, type Figure, SAMPLES } from './figure'
import { clamp, mix, rise, turnBetween } from './numbers'
import { type Dice, makeDice, Wander } from './random'
import type { Ride } from './ride'
import type { Vec } from './sculpt/clay'

/** One place the head has been. The body comes through the same place. */
interface Step {
  x: number
  y: number
  z: number
  roll: number
}

interface Sway {
  at: number
  pace: number
}

const STRIDE = 6
/** How far ahead it looks along a designed path to find its heading. */
const LOOK = 14
const MEMORY = 900
const GRAVITY = 520
const SMALLEST_TURN = 118
const HARDEST_PULL = 5200

export interface Course {
  /** Where it wants to go, as a heading on the page. */
  heading: number
  /** Speed it settles at in level flight. */
  speed: number
  /** Height above the page it wants: larger is nearer to the eye. */
  height: number
  /** How tightly it may turn, 1 is normal, 0.5 twice as tight. */
  tight?: number
  jaw?: number
  /** Air pushed by hand, pixels a second squared, along its course. */
  drive?: number
}

/**
 * The dragon in the air. The head flies: it has weight, builds speed in a
 * dive, spends it in a climb and swings wide in a turn. The body runs through
 * the same track, with slow waves of its own, and swings past in a turn.
 */
export class Flight {
  readonly figure: Figure
  private track: Step[] = []
  /** Distance flown since the last written step. */
  private since = 0
  x = 0
  y = 0
  z = 0
  private vz = 0
  heading = 0
  private spin = 0
  speed = 200
  private roll = 0
  private rolling = 0
  private flank = 1
  private flankAge = 0
  private sway: Sway[]
  private clock = 0
  private dice: Dice
  private waver: Wander
  /** Clouds it flies through. Their age runs from 0 to 1. */
  clouds: { x: number; y: number; size: number; age: number }[] = []
  /** How much of the body has come out of the splash, in pixels. */
  shown = Number.POSITIVE_INFINITY
  /** Lost in mist from this share of the body on. */
  veil = 0
  private jaw = 0
  private ridden = 0
  private pulled = 0

  constructor(figure: Figure) {
    this.figure = figure
    this.dice = makeDice(figure.seed + 0.77)
    this.waver = new Wander(this.dice, 0.5, 2.4)
    this.sway = Array.from({ length: SAMPLES }, () => ({ at: 0, pace: 0 }))
  }

  /** Takes off from a line it already has, nose first. */
  begin(line: readonly Step[], heading: number, speed: number) {
    const [neck] = line
    if (!neck) return
    this.track = line.map((step) => ({ ...step }))
    this.x = neck.x
    this.y = neck.y
    this.z = neck.z
    this.vz = 0
    this.heading = heading
    this.speed = speed
    this.roll = neck.roll
    this.rolling = 0
    this.spin = 0
    this.since = 0
    for (const sway of this.sway) {
      sway.at = 0
      sway.pace = 0
    }
  }

  /** A whole body laid out behind a spot, for an entrance from out of view. */
  enter(x: number, y: number, heading: number, speed: number, z: number) {
    const steps = Math.min(
      MEMORY,
      Math.ceil((this.figure.length * 1.3) / STRIDE)
    )
    const roll = Math.cos(heading) >= 0 ? -1.17 : 1.17
    this.begin(
      Array.from({ length: steps }, (_, i) => {
        const far = i * STRIDE
        const bend = Math.sin(far / 230) * 46 * rise(0, 300, far)
        return {
          x: x - Math.cos(heading) * far - Math.sin(heading) * bend,
          y: y - Math.sin(heading) * far + Math.cos(heading) * bend,
          z: z - far * 0.12,
          roll,
        }
      }),
      heading,
      speed
    )
    this.flank = Math.cos(heading) >= 0 ? 1 : -1
    this.shown = Number.POSITIVE_INFINITY
    this.figure.settle()
  }

  step(seconds: number, course: Course) {
    this.clock += seconds
    const tight = course.tight ?? 1
    const waver = this.waver.step(seconds) * 0.22
    const wave =
      Math.sin(this.clock * mix(1.5, 2.3, clamp(this.speed / 900))) * 0.3
    const wish = course.heading + (waver + wave) * clamp(tight)

    const off = turnBetween(this.heading, wish)
    const fastest = Math.min(
      this.speed / (SMALLEST_TURN * tight),
      HARDEST_PULL / Math.max(this.speed, 60) / Math.max(tight, 0.4)
    )
    const wanted = clamp(off * 3.6, -fastest, fastest)
    const slew = fastest * seconds * 5.2
    this.spin += clamp(wanted - this.spin, -slew, slew)
    this.heading += this.spin * seconds

    const sink = Math.sin(this.heading)
    const drag =
      (this.speed * this.speed - course.speed * course.speed) * 0.0011
    const effort = Math.max(0, course.speed - this.speed) * 2.4
    const push = GRAVITY * sink * 0.7 - drag + effort - Math.abs(this.spin) * 24
    this.speed = clamp(
      this.speed + (push + (course.drive ?? 0)) * seconds,
      70,
      2600
    )
    const wantZ = (course.height - this.z) * 2.6 - this.vz * 3
    this.vz += wantZ * seconds
    this.z += this.vz * seconds

    this.x += Math.cos(this.heading) * this.speed * seconds
    this.y += Math.sin(this.heading) * this.speed * seconds
    this.bank(seconds)
    this.remember(this.speed * seconds)
    this.swing(seconds)

    const wantJaw = course.jaw ?? clamp((Math.abs(off) - 0.5) * 0.4, 0.06, 0.3)
    this.jaw += (wantJaw - this.jaw) * Math.min(1, seconds * 7)
    this.pour(this.speed * seconds)
  }

  /** How far along its designed path it is, in pixels. Only ever grows. */
  get ridingAt() {
    return this.ridden
  }

  /** Starts along a designed path. */
  mount() {
    this.ridden = 0
    this.pulled = 0
  }

  /**
   * Follows a designed path at its own speed. `top` is the page pixel at the
   * top of the screen, because the path is drawn in screen terms. Returns how
   * much of the path lies behind it, 0 to 1.
   */
  follow(
    seconds: number,
    ride: Ride,
    {
      top,
      speed,
      jaw,
      agile,
    }: { top: number; speed: number; jaw: number; agile: number }
  ): number {
    this.clock += seconds
    const eased =
      speed * Math.min(1, agile / Math.max(Math.abs(this.spin), 0.1))
    this.speed += (eased - this.speed) * Math.min(1, seconds * 3.2)
    this.ridden += this.speed * seconds
    const [x, y, z] = ride.at(this.ridden)
    const isEnding = this.ridden + LOOK >= ride.length
    const [ax, ay] = ride.at(isEnding ? ride.length - LOOK * 2 : this.ridden)
    const [nx, ny] = ride.at(isEnding ? ride.length : this.ridden + LOOK)
    this.vz = (z - this.z) / Math.max(seconds, 1e-3)
    this.x = x
    this.y = y + top
    this.z = z
    const step = turnBetween(this.heading, Math.atan2(ny - ay, nx - ax))
    this.heading += step * Math.min(1, seconds * 20)
    this.spin +=
      (step / Math.max(seconds, 1e-3) - this.spin) * Math.min(1, seconds * 9)
    this.bank(seconds)
    this.remember(this.speed * seconds)
    this.swing(seconds)
    this.jaw += (jaw - this.jaw) * Math.min(1, seconds * 7)
    this.pour(this.speed * seconds)
    return this.ridden / ride.length
  }

  /** 1 deep in a cloud, 0 in clear air. */
  private clouded(x: number, y: number): number {
    let most = 0
    for (const cloud of this.clouds) {
      const far = Math.hypot(x - cloud.x, (y - cloud.y) * 1.5) / cloud.size
      const alive = rise(0, 0.25, cloud.age) * rise(1, 0.6, cloud.age)
      most = Math.max(most, rise(0.95, 0.25, far) * alive)
    }
    return most
  }

  /** More of the body comes out of the splash as the head flies on. */
  private pour(far: number) {
    if (!Number.isFinite(this.shown)) return
    this.shown += far
    const { length, dragon } = this.figure
    const isWhole = dragon >= 1 && this.shown > length + 40
    if (isWhole) this.shown = Number.POSITIVE_INFINITY
  }

  /** The end still in the water is drawn up to the surface. */
  drawUp(far: number, most: number) {
    if (this.pulled >= most || !Number.isFinite(this.shown)) return
    const step = Math.min(far, most - this.pulled)
    this.pulled += step
    this.shown -= step
  }

  /** Back to the sky: it rolls through its back when it changes sides. */
  private bank(seconds: number) {
    const across = Math.cos(this.heading)
    this.flankAge += seconds
    if (
      Math.sign(across) !== this.flank &&
      Math.abs(across) > 0.3 &&
      this.flankAge > 0.3
    ) {
      this.flank = Math.sign(across)
      this.flankAge = 0
    }
    const upright = -1.17 * this.flank * this.figure.growth.side
    const lean = clamp(this.spin * 0.16, -0.5, 0.5)
    const pull = (upright + lean - this.roll) * 26 - this.rolling * 9.6
    this.rolling += pull * seconds
    this.roll += this.rolling * seconds
  }

  /**
   * Notes the way in even strides, so distance along the track is true at any
   * speed. The first note always moves with the head.
   */
  private remember(far: number) {
    const { track } = this
    const head = track[0]
    if (!head) return
    const now: Step = { x: this.x, y: this.y, z: this.z, roll: this.roll }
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

  /** Slow waves run down the body, and a turn throws it outward. */
  private swing(seconds: number) {
    const { sway, clock, speed, figure } = this
    const { length } = figure
    const calm = clamp(1 - speed / 1100, 0.25, 1)
    for (const [i, spot] of sway.entries()) {
      const share = i / (SAMPLES - 1)
      const loose = rise(0.04, 0.5, share)
      const wave =
        Math.sin((share * length) / 128 - clock * 2.7) *
        length *
        0.017 *
        loose *
        calm
      const thrown = this.bendAt(share * length) * speed * speed * 0.011 * loose
      const goal = wave + clamp(thrown, -46, 46)
      spot.pace += ((goal - spot.at) * 46 - spot.pace * 7.4) * seconds
      spot.at += spot.pace * seconds
    }
  }

  private placeAt(far: number): Step {
    const { track, since } = this
    const [head] = track
    const last = track.at(-1)
    if (!(head && last)) return { x: this.x, y: this.y, z: this.z, roll: 0 }
    if (far <= since) {
      const next = track[1] ?? head
      const share = since > 0 ? far / since : 0
      return blendStep(head, next, share)
    }
    const place = (far - since) / STRIDE + 1
    const i = Math.min(track.length - 2, Math.floor(place))
    const from = track[i]
    const to = track[i + 1]
    if (!(from && to)) return last
    return blendStep(from, to, Math.min(1, place - i))
  }

  private bendAt(far: number): number {
    const a = this.placeAt(Math.max(0, far - 30))
    const b = this.placeAt(far)
    const c = this.placeAt(far + 30)
    const first = Math.atan2(a.y - b.y, a.x - b.x)
    const second = Math.atan2(b.y - c.y, b.x - c.x)
    return turnBetween(second, first) / 30
  }

  pose(seconds: number) {
    const { figure, speed, sway } = this
    const fading = Math.min(80, this.shown * 0.3)
    const { line, length } = figure
    for (const [i, spot] of line.entries()) {
      const share = i / (SAMPLES - 1)
      const far = Math.min(share * length, this.shown)
      const here = this.placeAt(far)
      const next = this.placeAt(far + 9)
      const dx = here.x - next.x
      const dy = here.y - next.y
      const size = Math.hypot(dx, dy) || 1
      const aside = sway[i]?.at ?? 0
      spot.x = here.x + (dy / size) * aside
      spot.y = here.y - (dx / size) * aside
      spot.z = here.z
      spot.roll = here.roll
      spot.lost = Math.max(
        this.lostAt(share),
        rise(this.shown - fading, this.shown - 6, share * length) * 1.12,
        this.clouded(here.x, here.y)
      )
    }
    const ahead = line[0]
    const behind = line[2]
    if (!(ahead && behind)) return
    const fast = clamp(speed / 900)
    const bearing: Bearing = {
      heading: this.heading + clamp(this.spin * 0.1, -0.3, 0.3),
      lift: clamp(this.vz / Math.max(speed, 200), -0.5, 0.5),
      jaw: this.jaw,
      spread: 1 - fast,
      steer: clamp(this.spin * 0.4, -1, 1),
      pace: clamp(0.35 + Math.abs(this.spin) * 0.3),
      tuck: rise(420, 900, speed) * (1 - clamp(Math.abs(this.spin) * 0.35)),
      rush: clamp(speed / 1000, 0.25, 1),
    }
    figure.follow(seconds, bearing)
  }

  private lostAt(share: number): number {
    return this.veil > 0 ? rise(1 - this.veil, 1.25 - this.veil, share) : 0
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

  /** The course that leads to a spot. */
  toward(x: number, y: number): number {
    return Math.atan2(y - this.y, x - this.x)
  }

  get spot(): Vec {
    return [this.x, this.y, this.z]
  }
}

const blendStep = (a: Step, b: Step, share: number): Step => ({
  x: mix(a.x, b.x, share),
  y: mix(a.y, b.y, share),
  z: mix(a.z, b.z, share),
  roll: mix(a.roll, b.roll, share),
})

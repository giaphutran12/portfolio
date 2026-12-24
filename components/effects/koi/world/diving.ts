import { DIVE_TURN, type Flight } from '@/components/effects/koi/flying/flight'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, DOWN, mix, rise } from '@/components/effects/koi/shared/numbers'
import { MARGIN } from './staying-in-window'
import type { World } from './world'

/** It dives as fast as the reader goes, but never slower than this. */
const LEAST_DIVE = 330
/** In a dive the head nears its place by so many times the way left, a second. */
const NEARS = 9
/** In a dive he leans in from the side so much at most, in radians. */
const LEANS = 0.7

/**
 * The page runs fast, and the dragon with it: head first, straight up or
 * straight down, the way the reader goes. It lives in the window now. The head flies
 * as fast as the page runs and the air takes the body back by the same amount,
 * so the head stays where it can be seen and the body streams out straight
 * behind it.
 */
export class Diving {
  private readonly world: World
  private readonly flight: Flight
  private isDiving = false
  private seconds = 0
  /** The fastest the page has run during this dive. */
  private peak = 0
  /** How fast the head moves through the window, pixels a second. */
  private glide = 0

  constructor(world: World, flight: Flight) {
    this.world = world
    this.flight = flight
  }

  forget() {
    this.isDiving = false
    this.seconds = 0
  }

  /** True once, in the first tick of the usual flight after a dive. */
  hasJustEnded(): boolean {
    const was = this.isDiving
    this.isDiving = false
    return was
  }

  withPage() {
    const { dive } = this.world
    this.noteSpeed()
    const ahead = clamp(this.speedAlong(1))
    const isTurningBack = ahead === 0
    const speed = this.speedWanted(ahead)
    const { inward, roomAside } = this
    const lean = inward * this.leanIn(roomAside)
    const { x } = this.flight
    this.flight.flyDive(TICK, {
      heading: dive.direction * (DOWN - lean),
      speed,
      nimble: DIVE_TURN,
      keen: 14,
      eager: 28,
      /** On reversal he must shed the old speed before turning across the window. */
      acceleration:
        isTurningBack && this.flight.speed > speed
          ? Number.POSITIVE_INFINITY
          : this.acceleration,
      stretch: mix(0.45, 1, dive.power),
      side: Math.sin(this.flight.heading) > 0 ? -inward : inward,
      jaw: 0.25,
    })
    this.flight.shift(0, this.world.scrolledPx)
    /** On a slant his way across is his own: only the height is taken back. */
    this.takeBackHeight(lean ? 0 : Math.cos(this.flight.heading))
    this.takeBackOutward((x - this.flight.x) * inward, roomAside)
  }

  /** The page stops: one easy curve, out of the dive and into his usual way. */
  brake(heading: number, speed: number) {
    const { flight } = this
    this.seconds = 0
    flight.flyDive(TICK, {
      heading,
      speed,
      nimble: 1.85,
      keen: 4,
      eager: 9,
      acceleration: this.acceleration,
      stretch: 0,
      side: Math.sign(flight.turnSpeed) || 1,
      jaw: 0.4,
    })
    this.glide += (speed - this.glide) * 0.2
    this.slip(flight.speed, Math.cos(flight.heading))
  }

  private noteSpeed() {
    const { dive } = this.world
    if (!this.isDiving) {
      this.isDiving = true
      this.glide = this.speedAlong(this.flight.speed)
    }
    if (!this.seconds) this.peak = 0
    this.peak = Math.max(this.peak, dive.speed)
    this.seconds += TICK
  }

  /** The part of a speed that goes the way the reader goes. */
  private speedAlong(speed: number): number {
    const { dive } = this.world
    return Math.sin(this.flight.heading) * dive.direction * speed
  }

  private speedWanted(ahead: number): number {
    const { dive, mainAnimal } = this.world
    /** Let the old bend stream out behind him before he turns back across it.
     * Even a short dive should pull most of a body length through the turn. */
    const stream =
      mainAnimal.animalBody.length * 1.15 * (1 - rise(0.53, 0.8, this.seconds))
    return mix(
      this.flight.tightest * DIVE_TURN,
      Math.max(dive.speed, LEAST_DIVE, stream),
      ahead ** 12
    )
  }

  /** The way to the middle of the window, 1 to the right and -1 to the left. */
  private get inward(): 1 | -1 {
    return this.flight.x < this.world.view.width / 2 ? 1 : -1
  }

  /** What is left at the nearer side for a whole head, below 0 too near to it. */
  private get roomAside(): number {
    const { view, mainAnimal } = this.world
    const face = mainAnimal.animalBody.unit * 1.5
    const side = this.inward > 0 ? 0 : view.width
    return (this.flight.x - side) * this.inward - face - MARGIN
  }

  /** The air takes back what the head flew ahead of its place in the window. */
  private takeBackHeight(across: number) {
    const { flight, world } = this
    const { dive, view } = world
    const fast = this.speedAlong(flight.speed)
    /** Where it would be if the air took back all of this tick. */
    const place = flight.y - dive.direction * Math.max(0, fast) * TICK
    const left = (view.top + dive.placeIn(view.height) - place) * dive.direction
    this.glide += (clamp(left * NEARS, -500, 3600) - this.glide) * 0.5
    this.slip(fast, across)
  }

  /** Turning at a side he flies outward: the air takes back what has no room. */
  private takeBackOutward(flownPx: number, room: number) {
    const spare = flownPx - Math.max(0, room) * NEARS * TICK
    if (spare > 0) this.flight.shift(this.inward * spare, 0)
  }

  private slip(speed: number, across: number) {
    const slipPx = Math.max(0, speed - this.glide) * TICK
    if (slipPx === 0) return
    this.flight.shift(-across * slipPx, -Math.sin(this.flight.heading) * slipPx)
  }

  /** Too near to a side he slants in by himself, less and less, until he fits. */
  private leanIn(room: number): number {
    const across = Math.max(0, -room) * NEARS
    const fast = Math.max(this.flight.speed, LEAST_DIVE)
    return Math.min(LEANS, Math.asin(Math.min(1, across / fast)))
  }

  /** Only a fast flick needs a sharper change of speed, both in and out. */
  private get acceleration(): number {
    return Math.max(7500, this.peak * 7)
  }
}

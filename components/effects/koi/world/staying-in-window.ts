import type { Flight } from '@/components/effects/koi/flying/flight'
import type { FlightCourse } from '@/components/effects/koi/motion/flight-motion'
import { TICK } from '@/components/effects/koi/shared/clock'
import {
  clamp,
  mix,
  type Point,
  rise,
} from '@/components/effects/koi/shared/numbers'
import { HEADER_PX } from '@/components/effects/koi/shared/window-view'
import type { World } from './world'

/** Pixels between its face and the edge of the window, whatever happens. */
export const MARGIN = 44
/** At rest it wanders on its own, and only the neck is held, this far in. */
const LOOSE = 6
/** Seconds without scrolling, after which it is at rest. */
export const RESTS = 1.5
/** While the page moves he looks so many seconds ahead, and turns in time. */
const FORESIGHT = 0.65
/** Quickest it is pushed back in from there, in pixels a tick. */
export const PUSH = 60
/** Seconds a dive may take to bring him in from outside. */
const SETTLED = 1.2

/**
 * He may swim out over the edge and comes round by himself: nothing ever
 * pushes him. Only in a dive his head keeps its height in the window.
 */
export class StayingInWindow {
  private readonly world: World
  private readonly flight: Flight
  private isHeadOut = false
  /** Seconds since all of him is out of the window. */
  private secondsGone = 0
  /** Seconds since a dive found him outside. Once he is in, he is held firmly. */
  private secondsHeld = 0
  /** It comes in from the edge, and nothing holds it inside yet. */
  private isEntering = false

  constructor(world: World, flight: Flight) {
    this.world = world
    this.flight = flight
  }

  enter() {
    this.isEntering = true
  }

  step() {
    if (this.world.dive.isOn || this.isEntering) this.holdHead()
    else this.noteWhetherOutside()
  }

  get isAllGone(): boolean {
    return this.secondsGone > 0
  }

  get mustTurnBack(): boolean {
    return this.isAllGone || this.isHeadOut || this.isLeaving
  }

  /** On this course he will soon be out of the window. */
  get isLeaving(): boolean {
    const { x, y, heading, speed } = this.flight
    const { view } = this.world
    const far = speed * FORESIGHT
    const nextX = x + Math.cos(heading) * far
    const nextY = y + Math.sin(heading) * far - view.top
    return nextX < 0 || nextX > view.width || nextY < 0 || nextY > view.height
  }

  /** From outside he turns to the middle of the window. */
  courseBack(speed: number): FlightCourse {
    const { flight, world } = this
    const { view } = world
    const x = view.width / 2 - flight.x
    const y = view.top + view.height / 2 - flight.y
    return { heading: Math.atan2(y, x), steady: 1, speed }
  }

  private noteWhetherOutside() {
    const { view, mainAnimal } = this.world
    const isIn = ({ x, y }: Point) =>
      x > 0 &&
      x < view.width &&
      y > view.top + HEADER_PX &&
      y < view.top + view.height
    this.isHeadOut = !isIn(this.flight.jawTips)
    const isGone = this.isHeadOut && !mainAnimal.animalBody.spine.some(isIn)
    this.secondsGone = isGone ? this.secondsGone + TICK : 0
    this.secondsHeld = 0
  }

  private holdHead() {
    this.isHeadOut = false
    this.secondsGone = 0
    const offPx = this.offTheWindow()
    if (offPx === 0) {
      this.secondsHeld = SETTLED
      this.isEntering = false
      return
    }
    if (this.isEntering && !this.world.dive.isOn) return
    this.isEntering = false
    /** Taken by surprise outside, he comes in softly. */
    this.secondsHeld += TICK
    const most = PUSH * mix(0.06, 1, rise(0.1, SETTLED, this.secondsHeld))
    this.flight.shift(0, clamp(offPx, -most, most))
  }

  /** How far his neck and his face have to go down, or up, to be inside. */
  private offTheWindow(): number {
    const { flight, world } = this
    const { view, mainAnimal, dive } = world
    const isResting = world.secondsSinceScroll > RESTS
    const margin = isResting ? LOOSE : MARGIN
    /** Turning round in a dive, it would slip under the bar of the page. */
    const roof = dive.isBusy ? HEADER_PX + MARGIN / 2 : margin
    const facePx = isResting ? 0 : mainAnimal.animalBody.unit * 1.5
    const faceY = flight.y + Math.sin(flight.heading) * facePx
    const top = view.top + roof
    const low = view.top + view.height - margin
    return (
      Math.max(0, top - Math.min(flight.y, faceY)) -
      Math.max(0, Math.max(flight.y, faceY) - low)
    )
  }
}

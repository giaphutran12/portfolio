import { DIVE_TURN, type Flight } from '@/components/effects/koi/flying/flight'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, DOWN, mix, rise } from '@/components/effects/koi/shared/numbers'
import { MARGIN } from './staying-in-window'
import type { World } from './world'

const LEAST_DIVE = 330
const NEARS = 9
const LEANS = 0.7

export class Diving {
  private readonly world: World
  private readonly flight: Flight
  private isDiving = false
  private seconds = 0
  private peak = 0
  private glide = 0

  constructor(world: World, flight: Flight) {
    this.world = world
    this.flight = flight
  }

  forget() {
    this.isDiving = false
    this.seconds = 0
  }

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
      acceleration:
        isTurningBack && this.flight.speed > speed
          ? Number.POSITIVE_INFINITY
          : this.acceleration,
      stretch: mix(0.45, 1, dive.power),
      side: Math.sin(this.flight.heading) > 0 ? -inward : inward,
      jaw: 0.25,
    })
    this.flight.shift(0, this.world.scrolledPx)
    this.takeBackHeight(lean ? 0 : Math.cos(this.flight.heading))
    this.takeBackOutward((x - this.flight.x) * inward, roomAside)
  }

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

  private speedAlong(speed: number): number {
    const { dive } = this.world
    return Math.sin(this.flight.heading) * dive.direction * speed
  }

  private speedWanted(ahead: number): number {
    const { dive, mainAnimal } = this.world
    const stream =
      mainAnimal.animalBody.length * 1.15 * (1 - rise(0.53, 0.8, this.seconds))
    return mix(
      this.flight.tightest * DIVE_TURN,
      Math.max(dive.speed, LEAST_DIVE, stream),
      ahead ** 12
    )
  }

  private get inward(): 1 | -1 {
    return this.flight.x < this.world.view.width / 2 ? 1 : -1
  }

  private get roomAside(): number {
    const { view, mainAnimal } = this.world
    const face = mainAnimal.animalBody.unit * 1.5
    const side = this.inward > 0 ? 0 : view.width
    return (this.flight.x - side) * this.inward - face - MARGIN
  }

  private takeBackHeight(across: number) {
    const { flight, world } = this
    const { dive, view } = world
    const fast = this.speedAlong(flight.speed)
    const place = flight.y - dive.direction * Math.max(0, fast) * TICK
    const left = (view.top + dive.placeIn(view.height) - place) * dive.direction
    this.glide += (clamp(left * NEARS, -500, 3600) - this.glide) * 0.5
    this.slip(fast, across)
  }

  private takeBackOutward(flownPx: number, room: number) {
    const spare = flownPx - Math.max(0, room) * NEARS * TICK
    if (spare > 0) this.flight.shift(this.inward * spare, 0)
  }

  private slip(speed: number, across: number) {
    const slipPx = Math.max(0, speed - this.glide) * TICK
    if (slipPx === 0) return
    this.flight.shift(-across * slipPx, -Math.sin(this.flight.heading) * slipPx)
  }

  private leanIn(room: number): number {
    const across = Math.max(0, -room) * NEARS
    const fast = Math.max(this.flight.speed, LEAST_DIVE)
    return Math.min(LEANS, Math.asin(Math.min(1, across / fast)))
  }

  private get acceleration(): number {
    return Math.max(7500, this.peak * 7)
  }
}

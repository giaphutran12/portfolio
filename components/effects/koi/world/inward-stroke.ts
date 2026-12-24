import type { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import type { Flight } from '@/components/effects/koi/flying/flight'
import type { FlightCourse } from '@/components/effects/koi/motion/flight-motion'
import { TICK } from '@/components/effects/koi/shared/clock'
import type { Point } from '@/components/effects/koi/shared/numbers'
import type { WindowView } from '@/components/effects/koi/shared/window-view'

const LASTS_SECONDS = 3.5

/** One inward stroke after a dive, to the far side of the window, before he joins his line again. */
export class InwardStroke {
  private readonly flight: Flight
  private goal: Point | null = null
  private secondsLeft = 0

  constructor(flight: Flight) {
    this.flight = flight
  }

  get isOn(): boolean {
    return this.goal !== null
  }

  begin(view: WindowView, direction: number) {
    const isLeft = this.flight.x < view.width / 2
    this.secondsLeft = LASTS_SECONDS
    this.goal = {
      x: view.width * (isLeft ? 0.95 : 0.05),
      y: view.top + view.height * (0.5 - direction * 0.22),
    }
  }

  end() {
    this.goal = null
  }

  shift(along: number) {
    if (this.goal) this.goal.y += along
  }

  get heading(): number {
    const { x, y } = this.toGoal
    return Math.atan2(y, x)
  }

  /** The course of the stroke, or null once it is over. */
  course(
    speed: number,
    view: WindowView,
    emptySpace: EmptySpace
  ): FlightCourse | null {
    if (!this.goal) return null
    this.secondsLeft -= TICK
    const { flight, toGoal, heading } = this
    /** Leave the stroke before the target falls inside the turning circle. */
    const radius = Math.min(speed * 0.6, view.width * 0.28)
    const isNear = Math.hypot(toGoal.x, toGoal.y) <= radius * 0.8
    if (this.secondsLeft <= 0 || isNear) {
      this.end()
      return null
    }
    return {
      heading: emptySpace.steer(flight, heading, flight.speed / radius),
      speed,
      radius,
      steady: 0.85,
    }
  }

  private get toGoal(): Point {
    const { flight, goal } = this
    return { x: (goal?.x ?? 0) - flight.x, y: (goal?.y ?? 0) - flight.y }
  }
}

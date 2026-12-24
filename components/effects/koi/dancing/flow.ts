import type { Flight } from '@/components/effects/koi/flying/flight'
import { easeToward } from '@/components/effects/koi/shared/easing'
import { clamp } from '@/components/effects/koi/shared/numbers'
import type { WindowView } from '@/components/effects/koi/shared/window-view'
import type { DanceGround } from './dance-ground'
import { GENTLE_TURN, TOP_SPEED } from './strokes'

const NEVER_AGAIN_WITHIN = 3
const FORGETS_AFTER = 16
const TIRED = 0.18
const RESTED = 0.4
const FRESH = 0.9
const RESTS_PER_SECOND = 0.33
const SLOW = 0.25
const FAST = 0.45
const ROOM = 1.2
const REMEMBERS_SECONDS = 5

export class Flow {
  private energy = 0.6
  private lately: string[] = []
  sidePull = 0
  private speed = 0
  private edgeAhead = 0
  private outside = 0
  private height = 0

  live(seconds: number, { x, turnSpeed }: Flight, { width }: WindowView) {
    if (Math.abs(turnSpeed) < GENTLE_TURN) this.gain(seconds * RESTS_PER_SECOND)
    this.sidePull = easeToward(
      this.sidePull,
      clamp(x / width) * 2 - 1,
      1 / REMEMBERS_SECONDS,
      seconds
    )
  }

  sense(flight: Flight, ground: DanceGround) {
    const { one, centre } = ground
    this.speed = flight.speed / (TOP_SPEED * one)
    this.edgeAhead = ground.edgeAheadPx(flight) / one
    this.outside = ground.outsidePx(flight)
    this.height = centre.y - flight.y
  }

  remember({ name, effort }: { name: string; effort: number }) {
    this.gain(-effort)
    this.lately = [name, ...this.lately].slice(0, FORGETS_AFTER)
  }

  didLately({ name }: { name: string }): boolean {
    return this.lately.slice(0, NEVER_AGAIN_WITHIN).includes(name)
  }

  howLatelyDid({ name }: { name: string }): number {
    const ago = this.lately.indexOf(name)
    return ago < 0 ? 0 : 1 - ago / FORGETS_AFTER
  }

  isTired(): boolean {
    return this.energy < TIRED
  }

  isRested(): boolean {
    return this.energy > RESTED
  }

  isFresh(): boolean {
    return this.energy > FRESH
  }

  isSlow(): boolean {
    return this.speed < SLOW
  }

  isFast(): boolean {
    return this.speed > FAST
  }

  isHigh(): boolean {
    return this.height > 0
  }

  isInTheWindow(): boolean {
    return this.outside === 0
  }

  hasRoomAhead(): boolean {
    return this.edgeAhead > ROOM
  }

  private gain(energy: number) {
    this.energy = clamp(this.energy + energy)
  }
}

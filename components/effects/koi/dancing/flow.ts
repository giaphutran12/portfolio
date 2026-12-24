import type { Flight } from '@/components/effects/koi/flying/flight'
import { peopleBeside } from '@/components/effects/koi/flying/flying-area'
import { easeToward } from '@/components/effects/koi/shared/easing'
import { clamp } from '@/components/effects/koi/shared/numbers'
import { type DanceGround, type Floor, isOver } from './dance-ground'
import { GENTLE_TURN, TOP_SPEED } from './strokes'

const NEVER_AGAIN_WITHIN = 3
const FORGETS_AFTER = 16
const TIRED = 0.18
const RESTED = 0.4
const RESTS_PER_SECOND = 0.33
const SLOW = 0.25
const FAST = 0.45
const ROOM = 1.2
const REMEMBERS_SECONDS = 5

interface Feat {
  name: string
  effort: number
}

function howLately(name: string, lately: readonly string[]): number {
  const ago = lately.indexOf(name)
  return ago < 0 ? 0 : 1 - ago / FORGETS_AFTER
}

export class Flow {
  private energy = 0.6
  private lately: string[] = []
  private entrances: string[] = []
  sidePull = 0
  overKingPx = 0
  private speed = 0
  private edgeAhead = 0
  private outside = 0
  private height = 0

  live(seconds: number, flight: Flight, floor: Floor) {
    const { x, turnSpeed, speed } = flight
    const { width } = floor.view
    const isOverTheKing = isOver(flight, peopleBeside(floor, floor.view))
    this.overKingPx = isOverTheKing ? this.overKingPx + speed * seconds : 0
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

  remember({ name, effort }: Feat, entrance: string | null) {
    this.gain(-effort)
    this.lately = [name, ...this.lately].slice(0, FORGETS_AFTER)
    if (!entrance) return
    this.entrances = [entrance, ...this.entrances].slice(0, FORGETS_AFTER)
  }

  didLately({ name }: { name: string }): boolean {
    return this.lately.slice(0, NEVER_AGAIN_WITHIN).includes(name)
  }

  howLatelyDid({ name }: { name: string }): number {
    return howLately(name, this.lately)
  }

  howLatelyCameBy(entrance: string | null): number {
    return entrance ? howLately(entrance, this.entrances) : 0
  }

  isTired(): boolean {
    return this.energy < TIRED
  }

  isRested(): boolean {
    return this.energy > RESTED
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

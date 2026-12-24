import type { HeadPose, Lump } from '@/components/effects/koi/body/animal-body'
import { Chewing, GAPE } from '@/components/effects/koi/eating/chewing'
import type { FlightCourse } from '@/components/effects/koi/motion/flight-motion'
import {
  easeToward,
  springSpeed,
  stepToward,
} from '@/components/effects/koi/shared/easing'
import {
  clamp,
  mix,
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'

const FACE = { roll: 1.62, yaw: 0.5, nod: 0.3, lift: 0.98, jaw: 0.3 } as const
const STARE = { yaw: 1.25, nod: 0.15, lift: 0.98 } as const
const AT_HOME = { yaw: 0.24, nod: 0.3, lift: 0 } as const
export const FASTEST_FACE = 3.5
const FACE_PULL = 60
export const DANCE_ROLL = 18
const UPPER_JAW_LIFTS = 0.55
const FASTEST_NOD = 2.1

export interface Carrier extends Point {
  heading: number
  turnSpeed: number
  roll: number
  backSide: number
  isGoingHome: boolean
}

export class DragonHead {
  readonly chewing = new Chewing()
  roll = 0
  private rollSpeed = 0
  jaw = 0
  private yaw = 0
  private nod = 0
  private lift = 0
  lead = 0
  private leapPx = 0
  private leapSide = 1
  private reachPx = 0

  begin(roll: number, { yaw, nod, jaw }: HeadPose) {
    this.roll = roll
    this.rollSpeed = 0
    this.yaw = yaw / (Math.sin(roll) || 1)
    this.nod = nod
    this.lift = 0
    this.jaw = jaw
    this.lead = 0
    this.leapPx = 0
    this.reachPx = 0
    this.chewing.forget()
  }

  get neckAsidePx() {
    return this.leapPx + this.reachPx
  }

  get gaze() {
    const over = Math.max(0, Math.cos(this.roll))
    const { thrown } = this.chewing
    return {
      yaw: (this.yaw + thrown.yaw) * Math.sin(this.roll),
      nod: this.nod + thrown.nod + this.lift * over + this.upperJawLift,
    }
  }

  get upperJawLift(): number {
    return UPPER_JAW_LIFTS * clamp((this.jaw - FACE.jaw) / (GAPE - FACE.jaw))
  }

  step(
    seconds: number,
    carrier: Carrier,
    course: Partial<FlightCourse>
  ): Lump | null | undefined {
    if (course.roll === undefined) this.rollToReader(seconds, carrier)
    else this.rollWithBody(seconds, carrier)
    const lump = this.moveJaw(seconds, course)
    this.chewing.throwHead(seconds)
    this.aim(seconds, carrier, course)
    return lump
  }

  strike(seconds: number, unitPx: number, freeSide: number) {
    if (Math.abs(this.leapPx) < unitPx * 0.2) this.leapSide = freeSide
    this.leapPx += this.chewing.leap(seconds, unitPx * this.leapSide)
    this.reachPx += this.chewing.reach(seconds)
    this.reachPx = easeToward(this.reachPx, 0, 3, seconds)
  }

  private rollWithBody(seconds: number, { roll }: Carrier) {
    this.roll = danceRollToward(this.roll, roll, seconds)
    this.rollSpeed = 0
  }

  private rollToReader(
    seconds: number,
    { isGoingHome, roll, backSide }: Carrier
  ) {
    const upright = isGoingHome ? roll : backSide * FACE.roll
    const speed = springSpeed(
      upright - this.roll,
      this.rollSpeed,
      FACE_PULL,
      seconds
    )
    this.rollSpeed = clamp(speed, -FASTEST_FACE, FASTEST_FACE)
    this.roll += this.rollSpeed * seconds
  }

  private moveJaw(
    seconds: number,
    { jaw = FACE.jaw, hungry = 0 }: Partial<FlightCourse>
  ) {
    this.jaw = easeToward(this.jaw, jaw, jaw > this.jaw ? 13 : 6, seconds)
    const meal = this.chewing.chew(seconds, { jaw: this.jaw, hungry })
    if (meal) this.jaw = meal.jaw
    return meal?.lump
  }

  private aim(
    seconds: number,
    carrier: Carrier,
    { look, hungry = 0, stares = false }: Partial<FlightCourse>
  ) {
    const face = stares ? STARE : FACE
    const held = carrier.isGoingHome ? AT_HOME : face
    const yaw = held.yaw * (look ? 0.85 : 1)
    const nod = held.nod + (look ? nodToward(look, carrier, hungry) : 0)
    this.yaw = easeToward(this.yaw, yaw, 3, seconds)
    this.nod = stepToward(
      this.nod,
      easeToward(this.nod, nod, mix(3, 11, hungry), seconds),
      FASTEST_NOD * seconds
    )
    this.lift = easeToward(this.lift, held.lift, 3, seconds)
  }
}

export const danceRollToward = (
  roll: number,
  wanted: number,
  seconds: number
) =>
  stepToward(roll, easeToward(roll, wanted, 14, seconds), DANCE_ROLL * seconds)

export const bendLead = (turnSpeed: number) =>
  clamp(turnSpeed * 0.08, -0.2, 0.2)

function nodToward(
  look: Point,
  { x, y, heading, backSide }: Carrier,
  hungry: number
): number {
  const off = turnBetween(heading, Math.atan2(look.y - y, look.x - x))
  if (Math.abs(off) >= 1.6) return 0
  const most = 0.25 + 0.55 * hungry
  return clamp(off * backSide * mix(0.5, 0.9, hungry), -most, most)
}

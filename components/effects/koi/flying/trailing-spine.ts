import {
  mix,
  type Point,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'

/** Right behind the head the body bends as the head did, up to this share. */
const NECK = 0.1
/** From here back it has unbent as far as it ever does. */
const EASED = 0.5
/** So much of every bend is left there. */
const LEFT = 0.35

/**
 * The spine of the dragon in the air. The head strikes wherever it likes, and
 * the body hangs from it the way that is easiest: the farther back, the less it
 * keeps of the bends the head has flown. So it never runs through them again,
 * and no loop is ever pulled tight.
 */
export class TrailingSpine {
  /** The way the head flew at this place, and the way the body lies there. */
  private flown: number
  private lies: number
  private readonly spot: Point
  /** 0 keeps every bend, as on the rail. 1 is free flight. */
  private readonly loose: number

  constructor(head: Point, way: number, loose: number) {
    this.spot = { x: head.x, y: head.y }
    this.flown = way
    this.lies = way
    this.loose = loose
  }

  /** The way the body lies here, from the tail to the head. */
  get way(): number {
    return this.lies
  }

  /** One piece farther back, where the head once flew `way`. */
  next(way: number, { long, share }: { long: number; share: number }): Point {
    const { spot, loose } = this
    const kept = mix(1, LEFT, rise(NECK, EASED, share) * loose)
    const before = this.lies
    this.lies += turnBetween(this.flown, way) * kept
    this.flown = way
    const between = (before + this.lies) / 2
    spot.x -= Math.cos(between) * long
    spot.y -= Math.sin(between) * long
    return spot
  }
}

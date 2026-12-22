import type { Coat, Pose } from './anatomy'
import { clamp, mix, type Point, turnBetween } from './numbers'
import { Spine } from './spine'

export interface Water {
  width: number
  height: number
}

export interface Scare extends Point {
  /** 1 for a pointer that rests, more for one that rushes or clicks. */
  strength: number
}

const SCARE_REACH = 190

/** Lengths and widths for the size of the screen. */
export function buildFor({ width }: Water) {
  const scale = clamp(width / 1440, 0.46, 1.25)
  return {
    koi: { length: 318 * scale, girth: 39 * scale },
    dragon: { length: 1520 * scale, girth: 33 * scale },
    scale,
  }
}

export class Swimmer {
  dragon = 0
  heading: number
  speed = 60
  /** 0 at ease, 1 when it has to catch up with the visitor. */
  hurry = 0
  goal: Point
  coat: Coat
  position: Point
  spine: Spine
  private beat = Math.random() * 6
  shy: Scare | null = null
  private fear = 0
  private age = 0
  private build: ReturnType<typeof buildFor>
  private size: number

  constructor(start: Point, coat: Coat, water: Water, size = 1) {
    this.position = { ...start }
    this.goal = { x: water.width / 2, y: water.height / 2 }
    this.heading = Math.atan2(this.goal.y - start.y, this.goal.x - start.x)
    this.coat = coat
    this.size = size
    this.build = buildFor(water)
    this.spine = new Spine(start, this.heading, this.length)
  }

  get length(): number {
    const { koi, dragon } = this.build
    return mix(koi.length, dragon.length, this.dragon ** 1.15) * this.size
  }

  get girth(): number {
    const { koi, dragon } = this.build
    return mix(koi.girth, dragon.girth, this.dragon) * this.size
  }

  resize(water: Water) {
    this.build = buildFor(water)
  }

  /** The page scrolled below the water. */
  drift(dy: number) {
    this.position.y += dy
    this.spine.shift(0, dy)
  }

  /** Leans away from a bigger swimmer, all along its back. */
  giveWay(other: Swimmer) {
    const reach = (this.length + other.girth * 4) * 0.62
    this.shy = null
    let nearest = reach
    for (let i = 0; i <= 8; i++) {
      const spot = other.spine.place((i / 8) * other.spine.length, 0)
      const far = Math.hypot(this.position.x - spot.x, this.position.y - spot.y)
      if (far >= nearest) continue
      nearest = far
      this.shy = { x: spot.x, y: spot.y, strength: 1 - far / reach }
    }
  }

  swim(seconds: number, scare: Scare | null) {
    const { position, build } = this
    this.age += seconds
    let wanted = Math.atan2(this.goal.y - position.y, this.goal.x - position.x)
    wanted += Math.sin(this.age * 0.7 + this.coat.seed) * 0.32

    if (scare) {
      const dx = position.x - scare.x
      const dy = position.y - scare.y
      const reach = SCARE_REACH * build.scale * (0.7 + 0.5 * scare.strength)
      const near = 1 - Math.hypot(dx, dy) / reach
      if (near > 0) {
        wanted +=
          turnBetween(wanted, Math.atan2(dy, dx)) * Math.min(1, near * 2)
        this.fear = Math.max(this.fear, near * scare.strength)
      }
    }
    if (this.shy) {
      const away = Math.atan2(position.y - this.shy.y, position.x - this.shy.x)
      wanted += turnBetween(wanted, away) * Math.min(1, this.shy.strength * 1.6)
    }
    this.fear *= Math.exp(-seconds * 1.1)

    const agile =
      mix(1.35, 0.95, this.dragon) + this.fear * 1.6 + this.hurry * 1.4
    const turn = turnBetween(this.heading, wanted)
    this.heading += clamp(turn * 1.7, -agile, agile) * seconds

    const cruise = mix(104, 150, this.dragon) * mix(0.75, 1, build.scale)
    const surge = 1 + 0.2 * Math.sin(this.beat * 0.5)
    const target = cruise * surge * (1 + this.fear * 2.2 + this.hurry * 1.3)
    this.speed += (target - this.speed) * Math.min(1, seconds * 2.4)
    this.beat += seconds * (2.6 + (this.speed / (104 * build.scale)) * 2.1)

    position.x += Math.cos(this.heading) * this.speed * seconds
    position.y += Math.sin(this.heading) * this.speed * seconds
    this.spine.follow(position, this.length, (distance) => this.sway(distance))
  }

  private sway(distance: number): number {
    const share = distance / this.length
    const { girth, dragon, beat } = this
    const effort = 0.8 + Math.min(0.7, this.fear)
    const koi = this.length * 0.085 * (0.1 + 1.15 * share ** 1.8) * effort
    const serpent = girth * 1.15 * Math.min(1, share * 5 + 0.08)
    const koiTurn = beat - share * 5.6
    const serpentTurn = beat * 0.42 - distance / (girth * 3.6)
    return (
      koi * (1 - dragon) * Math.sin(koiTurn) +
      serpent * dragon * Math.sin(serpentTurn)
    )
  }

  pose(): Pose {
    return {
      spine: this.spine,
      dragon: this.dragon,
      girth: this.girth,
      time: this.age,
      beat: this.beat,
      coat: this.coat,
    }
  }
}

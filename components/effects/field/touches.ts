import type { Mark } from './brush'
import { dropMark, FINGER, KOI, type Marks, wakeOf } from './hand'
import type { SwimmerSpot } from './messages'
import {
  type Finger,
  lengthOf,
  type Piece,
  type Point,
  shareOut,
} from './stroke'
import { STEP } from './surface'

/** Koi send where they swam times this. */
const SWIMMER_STRETCH = 2.6
const SWIMMER_FRAMES_A_SECOND = 60
const SWIMMER_MARGIN = 60
const RING_LIFE_SECONDS = 0.7

interface Ring {
  at: Point
  strength: number
  age: number
}

/** Everything that touches the water, shared out over the steps of a frame. */
export class Touches {
  private rings: Ring[] = []
  private swims: Piece[] = []
  private finger: Finger

  constructor(finger: Finger) {
    this.finger = finger
  }

  ring(at: Point, strength: number) {
    this.rings.push({ at, strength, age: 0 })
  }

  /** Koi make the same wakes as a finger, only smaller. */
  swim(swimmers: readonly SwimmerSpot[], height: number) {
    for (const { x, y, vx, vy } of swimmers) {
      if (y < -SWIMMER_MARGIN || y > height + SWIMMER_MARGIN) continue
      const from = { x: x - vx / SWIMMER_STRETCH, y: y - vy / SWIMMER_STRETCH }
      this.swims.push({ from, to: { x, y } })
    }
  }

  forgetSwims() {
    this.swims = []
  }

  /** The marks of the next `count` steps, one entry for each. */
  take(count: number, firstStep: number, height: number): Marks[] {
    if (count <= 0) return []
    const { finger } = this
    const path = finger.take(count * STEP)
    const strokes = [
      { touch: FINGER, speed: finger.speed, runs: shareOut(path, count) },
      ...this.swims.map((swim) => ({
        touch: KOI,
        speed: lengthOf(swim) * SWIMMER_FRAMES_A_SECOND,
        runs: shareOut([swim], count),
      })),
    ]
    this.forgetSwims()
    return Array.from({ length: count }, (_, step) => {
      const clock = (firstStep + step) * STEP
      const wakes = strokes.map(({ runs, touch, speed }) =>
        wakeOf(runs[step] ?? [], { touch, speed, clock, height })
      )
      return {
        press: [...wakes.flatMap(({ press }) => press), ...this.takeRings()],
        stir: wakes.flatMap(({ stir }) => stir),
        ink: wakes.flatMap(({ ink }) => ink),
      }
    })
  }

  private takeRings(): Mark[] {
    const marks = this.rings.map(({ at, age, strength }) =>
      dropMark(at, age, strength)
    )
    for (const ring of this.rings) ring.age += STEP
    this.rings = this.rings.filter(({ age }) => age < RING_LIFE_SECONDS)
    return marks
  }
}

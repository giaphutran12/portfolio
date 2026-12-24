import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import type { Box } from '@/components/effects/koi/shared/box'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, rise } from '@/components/effects/koi/shared/numbers'
import type { Swimmer } from '@/components/effects/koi/swimming/swimmer'
import { agedBy } from '@/components/effects/koi/water/ageing'
import {
  alongBody,
  around,
  flanksOf,
} from '@/components/effects/koi/water/touched-areas'
import type { Drip, Push } from '@/components/effects/koi/water/water-surface'
import type { World } from '@/components/effects/koi/world/world'

const RING_SECONDS = 0.24
/** A ring is felt this far from its middle. */
const RING_REACH = 260
const WATER_SETTLES = 1.4
const TRACE_GAP_MS = 180

interface Ring {
  x: number
  y: number
  force: number
  age: number
}

/** The koi that are in the water now. In the fall and in the air he is not. */
export const swimmersOf = ({ mainAnimal, others, activity }: World) =>
  activity === 'swim' ? [mainAnimal, ...others] : others

export const bodiesOf = ({ mainAnimal, others }: World): AnimalBody[] =>
  [mainAnimal, ...others].map(({ animalBody }) => animalBody)

/** Where the surface moves, and for how long after. */
export class StirredWater {
  private rings: Ring[] = []
  private traces: { box: Box; age: number }[] = []
  private tracedAtMs = 0

  ring(x: number, y: number, force: number) {
    this.rings.push({ x, y, force, age: 0 })
  }

  age() {
    this.rings = agedBy(this.rings, TICK, () => RING_SECONDS)
    this.traces = agedBy(this.traces, TICK, () => WATER_SETTLES)
  }

  /**
   * What stirs the surface. A click sends out one ring; a body sends out fine
   * crests from both its flanks, pulse after pulse along its skin.
   */
  pushes(world: World): Push[] {
    const inFall = world.activity === 'scene' && world.mainAnimal.animalBody
    const bodies = bodiesOf(world).filter((body) => body !== inFall)
    return [
      ...bodies.flatMap((body) => flanksOf(body, world.clock)),
      ...this.rings.flatMap(pushOfRing),
    ]
  }

  /** In page pixels. What was wet a moment ago still is. */
  wetBoxes(world: World, nowMs: number): Box[] {
    const boxes = [
      ...swimmersOf(world).map(({ swimmingBody, length }) =>
        around(swimmingBody.links, length * 0.42)
      ),
      ...(world.isFlying ? alongBody(world.mainAnimal.animalBody) : []),
      ...this.rings.map((ring) => around([ring], RING_REACH)),
    ]
    if (nowMs - this.tracedAtMs > TRACE_GAP_MS) {
      this.tracedAtMs = nowMs
      for (const box of boxes) this.traces.push({ box, age: 0 })
    }
    return [...boxes, ...this.traces.map(({ box }) => box)]
  }
}

function pushOfRing({ x, y, force, age }: Ring): Push[] {
  const near = rise(0.22, 0, age)
  return near > 0 ? [[x, y, 60 + age * 700, force * 4.4 * near]] : []
}

/** Ink that food, beating tails and a fast dragon leave in this tick. */
export const dripsOf = (world: World): Drip[] => [
  ...world.foodPieces
    .filter(({ isEaten }) => !isEaten)
    .map(({ x, y }): Drip => [x, y, 7, 0.42]),
  ...swimmersOf(world).flatMap(inkOfTail),
  ...(world.isFlying ? inkOfFlight(world) : []),
]

function inkOfTail({ swimmingBody, length }: Swimmer): Drip[] {
  const tail = swimmingBody.links.at(-1)
  if (!tail) return []
  const { x, y, vx, vy, tx, ty, flow } = tail
  const beat = Math.abs((vx - flow.x) * -ty + (vy - flow.y) * tx)
  const ink = clamp((beat / length - 1.1) * 0.045, 0, 0.11)
  return ink > 0.004 ? [[x, y, length * 0.045, ink]] : []
}

function inkOfFlight({ mainAnimal, flight }: World): Drip[] {
  const tail = mainAnimal.animalBody.spine.at(-1)
  const fast = clamp(flight.speed / 1100 - 0.2)
  return tail && fast > 0 ? [[tail.x, tail.y, 11, 0.12 * fast]] : []
}

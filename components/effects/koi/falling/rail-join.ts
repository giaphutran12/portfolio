import type { SpinePoint } from '@/components/effects/koi/body/animal-body'
import { mix, rise, turnBetween } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import type { Place } from './fall-drawing'
import { ease } from './fall-story'

const JOIN_SECONDS = 1.1
const ON_RAIL = 0.9
const RAIL_SOON = 0.6
const FINER = 6

export const comesAlongRail = (at: number) => at > ON_RAIL

interface Landing extends Place {
  distance: number
}

export interface BodyBefore {
  spine: readonly SpinePoint[]
  scale: number
  ahead: Vec
}

export function landingsAlongRail(
  spine: readonly SpinePoint[],
  { head, end, gap }: { head: number; end: number; gap: number },
  placeAt: (distance: number) => Place
): Landing[] {
  const step = gap / FINER
  const start = Math.max(head, end) + gap * 2
  const looksForHead = Math.ceil((start - head) / step) + FINER * 4
  let last = start
  return spine.map((spot, i) => {
    const looks = i === 0 ? looksForHead : FINER * 3
    const landing = nearestLanding(spot, { last, step, looks }, placeAt)
    last = landing.distance
    return landing
  })
}

function nearestLanding(
  spot: SpinePoint,
  { last, step, looks }: { last: number; step: number; looks: number },
  placeAt: (distance: number) => Place
): Landing {
  let nearest = { ...placeAt(last), distance: last }
  let least = Number.POSITIVE_INFINITY
  for (let k = 0; k <= looks; k++) {
    const distance = last - k * step
    const place = placeAt(distance)
    const off = Math.hypot(place.x - spot.x, place.y - spot.y, place.z - spot.z)
    if (off >= least) continue
    least = off
    nearest = { ...place, distance }
  }
  return nearest
}

export class RailJoin {
  readonly turn: number
  readonly ahead: number
  private readonly offs: Omit<Place, 'faded'>[]
  private readonly behind: readonly number[] | null
  private age = 0

  constructor(
    before: BodyBefore,
    body: { spine: readonly SpinePoint[]; scale: number },
    {
      head,
      heading,
      landings,
    }: { head: number; heading: number; landings: readonly Landing[] | null }
  ) {
    const landed = landings?.[0]?.distance ?? head
    const [aheadX, aheadY] = before.ahead
    this.turn = turnBetween(heading, Math.atan2(aheadY, aheadX))
    this.ahead = landed - head
    this.behind = landings?.map(({ distance }) => landed - distance) ?? null
    this.offs = body.spine.map((to, i) => {
      const from = before.spine[i] ?? to
      const on = landings?.[i] ?? to
      return {
        x: from.x - on.x,
        y: from.y - on.y,
        z: from.z - on.z,
        roll: turnBetween(to.roll, from.roll),
        perspective:
          (from.perspective * before.scale) / body.scale - to.perspective,
      }
    })
  }

  grow(seconds: number) {
    this.age += seconds
  }

  leftAt(at: number): number {
    const left = 1 - ease(this.age / JOIN_SECONDS)
    return this.behind ? left * rise(RAIL_SOON, ON_RAIL, at) : left
  }

  behindAt(i: number, usual: number, at: number): number {
    const landed = this.behind?.[i]
    if (landed === undefined) return usual
    const left = this.leftAt(at)
    return mix(usual, landed, left) - this.ahead * left
  }

  pull(spine: readonly SpinePoint[], left: number) {
    for (const [i, spot] of spine.entries()) {
      const off = this.offs[i]
      if (!off) continue
      spot.x += off.x * left
      spot.y += off.y * left
      spot.z += off.z * left
      spot.roll += off.roll * left
      spot.perspective += off.perspective * left
    }
  }

  headOffPx(pxPerDistance: number): number {
    const [head] = this.offs
    if (!head) return 0
    return Math.hypot(head.x, head.y) + Math.abs(this.ahead) * pxPerDistance
  }
}

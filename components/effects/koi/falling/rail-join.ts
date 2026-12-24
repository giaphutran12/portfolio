import type { SpinePoint } from '@/components/effects/koi/body/animal-body'
import { mix, rise, turnBetween } from '@/components/effects/koi/shared/numbers'
import type { Vec } from '@/components/effects/koi/shared/vectors'
import type { Place } from './fall-drawing'
import { ease } from './fall-story'

/** Seconds until it lies on the rail, after it came from somewhere else. */
const JOIN_SECONDS = 1.1
/** From here on it comes flying, along the rail. */
const ON_RAIL = 0.9
/** And here it lies on the rail as the story wants it, whatever happened. */
const RAIL_SOON = 0.6
/** Looks between two samples of the body for the nearest place. */
const FINER = 6

export const comesAlongRail = (at: number) => at > ON_RAIL

/** A place on the rail, and how far along it. */
export interface Landing extends Place {
  distance: number
}

/** Where the animal was before the scene took it over. */
export interface BodyBefore {
  spine: readonly SpinePoint[]
  scale: number
  ahead: Vec
}

/**
 * Flown home it lies along the rail already, only not quite as far as it
 * should. So it slides along the loops, and is never pulled across them.
 */
export function landingsAlongRail(
  spine: readonly SpinePoint[],
  { head, end, gap }: { head: number; end: number; gap: number },
  placeAt: (distance: number) => Place
): Landing[] {
  const step = gap / FINER
  /** It landed at the very end, and the story may have gone on since. */
  let last = Math.max(head, end) + gap * 2
  const looksForHead = Math.ceil((last - head) / step) + FINER * 4
  return spine.map((spot, i) => {
    const looks = i === 0 ? looksForHead : FINER * 3
    let nearest = { ...placeAt(last), distance: last }
    let least = Number.POSITIVE_INFINITY
    for (let k = 0; k <= looks; k++) {
      const distance = last - k * step
      const { x, y, z, ...place } = placeAt(distance)
      const off = Math.hypot(x - spot.x, y - spot.y, z - spot.z)
      if (off >= least) continue
      least = off
      nearest = { ...place, x, y, z, distance }
    }
    last = nearest.distance
    return nearest
  })
}

/** How far everything still is from its place on the rail. */
export class RailJoin {
  /** How far the head was turned away from the rail, in radians. */
  readonly turn: number
  /** How far ahead of its place on the rail the head landed. */
  readonly ahead: number
  private readonly offs: Omit<Place, 'faded'>[]
  /** How far behind the head each place landed, if it came along the rail. */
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

  /** Share of the way onto the rail that is left at this place of the story. */
  leftAt(at: number): number {
    const left = 1 - ease(this.age / JOIN_SECONDS)
    /** A reader who races on leaves it less time: before the climb it is there. */
    return this.behind ? left * rise(RAIL_SOON, ON_RAIL, at) : left
  }

  /** Every piece stays behind the one before it, however fast the story runs. */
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

  /** How far the head had to go when it came onto the rail, in pixels. */
  headOffPx(pxPerDistance: number): number {
    const [head] = this.offs
    if (!head) return 0
    return Math.hypot(head.x, head.y) + Math.abs(this.ahead) * pxPerDistance
  }
}

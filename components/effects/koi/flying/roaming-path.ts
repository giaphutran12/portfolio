import {
  mix,
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { WindowView } from '@/components/effects/koi/shared/window-view'

import {
  type AreaClaims,
  type FlyingArea,
  flyingAreaFor,
  WHOLE_WINDOW,
} from './flying-area'

const FILLS = { width: 0.4, height: 0.34 } as const
const ABOVE = 0.2
const DRIFT = 0.24
const BREATH = 0.41
const LOOKS = 48
const SWEEP = 1.4
const HANG = 0.65
const LEAD = 1.4
const HASTE = 3

interface Flyer extends Point {
  heading: number
  radius: number
}

export class RoamingPath {
  private along: number | null = null
  private clock = 0
  private readonly field: FlyingArea = { ...WHOLE_WINDOW }

  private spotAt(angle: number, view: WindowView): Point {
    const { clock, field } = this
    const long = Math.sin(angle)
    const short = Math.sin(angle * 2 + 0.55 * Math.sin(clock * DRIFT * 2.7))
    const loop = 0.8 + 0.2 * Math.sin(angle + clock * BREATH)
    const lean = 0.3 * Math.sin(clock * DRIFT)
    const wide = FILLS.width
    const high = mix(FILLS.height, ABOVE, field.flat)
    const isTall = view.height * field.high > view.width * field.wide
    const across = isTall ? short : long * loop
    const down = isTall ? long * loop : short
    return {
      x:
        view.width *
        (field.x +
          wide * field.wide * (across + (isTall ? 0 : lean * down * 0.4))),
      y:
        view.top +
        view.height *
          (field.y + high * field.high * (down + lean * across * 0.5)),
    }
  }

  get tempo(): number {
    const loop = Math.sin(this.along ?? 0) ** 2
    return mix(SWEEP, HANG, loop)
  }

  rejoin() {
    this.along = null
  }

  private join(flyer: Flyer, view: WindowView): number {
    let best = 0
    let least = Number.POSITIVE_INFINITY
    for (let look = 0; look < LOOKS; look++) {
      const angle = (look / LOOKS) * Math.PI * 2
      const spot = this.spotAt(angle, view)
      const next = this.spotAt(angle + 0.1, view)
      const far = Math.hypot(spot.x - flyer.x, spot.y - flyer.y)
      const way = Math.atan2(next.y - spot.y, next.x - spot.x)
      const to = Math.atan2(spot.y - flyer.y, spot.x - flyer.x)
      const cost =
        far / flyer.radius +
        Math.abs(turnBetween(flyer.heading, to)) * 2 +
        Math.abs(turnBetween(to, way)) * 1.5
      if (cost >= least) continue
      least = cost
      best = angle
    }
    return best
  }

  private moveField(calls: AreaClaims, view: WindowView, seconds: number) {
    const { field } = this
    const wanted = flyingAreaFor(calls, view)
    const share = Math.min(1, seconds * 1.6)
    for (const side of ['x', 'y', 'wide', 'high', 'flat'] as const) {
      field[side] += (wanted[side] - field[side]) * share
    }
  }

  ahead(
    flyer: Flyer,
    view: WindowView,
    seconds: number,
    calls: AreaClaims = { lastWords: null, people: null }
  ): Point {
    this.clock += seconds
    this.moveField(calls, view, seconds)
    const lead = flyer.radius * LEAD
    let along = this.along ?? this.join(flyer, view)
    let spot = this.spotAt(along, view)
    const lost = Math.max(lead * 3, Math.max(view.width, view.height) * 0.6)
    if (Math.hypot(spot.x - flyer.x, spot.y - flyer.y) > lost) {
      along = this.join(flyer, view)
      spot = this.spotAt(along, view)
    }
    const step = (HASTE * seconds) / 4
    for (let i = 0; i < 4; i++) {
      if (Math.hypot(spot.x - flyer.x, spot.y - flyer.y) >= lead) break
      along += step
      spot = this.spotAt(along, view)
    }
    this.along = along
    return spot
  }
}

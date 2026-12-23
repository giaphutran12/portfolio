import type { Bearing, Sample } from '@/components/effects/koi/figure'
import { clamp, mix, rise } from '@/components/effects/koi/numbers'
import { type Dragon, type Look, longHalf } from './dragon'
import { LINKS } from './rope'

/** As many places as the flight writes down for the whole body. */
const SAMPLES = 64
/** Below this height it flies behind the page, in the dark. */
const DEPTH = 420

const soft = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b +
    (c - a) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (3 * b - a - 3 * c + d) * t * t * t)

/**
 * The grown dragon while it flies over the page: the same rope, laid along the
 * way its head flew. The flight thinks in pixels of the page, the rope in
 * pixels of the drawing; `scale` is between them.
 */
export class Airborne {
  readonly dragon: Dragon
  readonly seed = 3.4
  readonly line: Sample[] = Array.from({ length: SAMPLES }, () => ({
    x: 0,
    y: 0,
    z: 0,
    roll: 0,
    lost: 0,
  }))
  /** Page pixels for one pixel of the drawing. */
  scale = 0.2
  /** Share of the body, from the head, that is already gone. */
  eaten = 0
  /** Lost in mist from head to tail, 0 to 1. */
  faded = 0
  gaze = { x: 0, y: 0 }
  private jaw = 0.3
  private lead = 0

  constructor(dragon: Dragon) {
    this.dragon = dragon
  }

  get length() {
    return this.dragon.full * this.scale
  }

  /** Half the width of the body where it is thickest. */
  get unit() {
    return longHalf(0.15) * this.scale
  }

  settle() {
    this.dragon.head.settle()
  }

  shift(dx: number, dy: number) {
    for (const spot of this.line) {
      spot.x += dx
      spot.y += dy
    }
  }

  /** Takes over the line the flight has written, and dresses the rope. */
  follow(seconds: number, bearing: Bearing) {
    const { line, dragon, scale, eaten, faded } = this
    const { rope, full } = dragon
    rope.skin = 1
    for (let i = 0; i < LINKS; i++) {
      const share = i / (LINKS - 1)
      const place = share * (SAMPLES - 1)
      const k = Math.min(SAMPLES - 2, Math.floor(place))
      const t = place - k
      const a = line[Math.max(0, k - 1)]
      const b = line[k]
      const c = line[k + 1]
      const d = line[Math.min(SAMPLES - 1, k + 2)]
      if (!(a && b && c && d)) continue
      const high = mix(b.z, c.z, t)
      rope.x[i] = soft(a.x, b.x, c.x, d.x, t) / scale
      rope.y[i] = soft(a.y, b.y, c.y, d.y, t) / scale
      rope.z[i] = high / scale
      rope.half[i] = longHalf(share)
      rope.roll[i] = 90 - (mix(b.roll, c.roll, t) * 180) / Math.PI
      rope.light[i] = mix(0.45, 1, rise(-DEPTH, 40, high))
      const isEaten =
        rise(eaten + 0.012, eaten - 0.004, share) * (eaten > 0 ? 1 : 0)
      rope.lost[i] = Math.max(clamp(mix(b.lost, c.lost, t)), isEaten, faded)
    }
    this.jaw += (bearing.jaw - this.jaw) * Math.min(1, seconds * 8)
    this.lead += (bearing.steer * 0.16 - this.lead) * Math.min(1, seconds * 6)
    const leg = { grown: 1, claws: 1, loose: 1 }
    const look: Look = {
      growth: {
        skull: 1,
        antlers: 1,
        mane: 1,
        whiskers: 1,
        fangs: 1,
        eyes: 1,
      },
      stance: {
        jaw: 0.25 + this.jaw,
        yaw: this.gaze.x,
        nod: this.gaze.y,
        roll: ((rope.roll[8] ?? 0) * Math.PI) / 180,
        lead: this.lead,
      },
      legs: [leg, leg, leg, leg],
      fin: 1,
      tail: 1,
      paired: 1,
      length: full,
      size: 1,
      pace: clamp(bearing.rush),
    }
    dragon.dress(look, seconds)
  }
}

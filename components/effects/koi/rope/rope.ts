import { clamp, mix } from '@/components/effects/koi/numbers'
import type { Vec3 } from './vectors'

/** Samples along the one spine. Everything on the creature hangs on these. */
export const LINKS = 384
/** Rows of the sheet that is sent to the graphics card. */
export const SHEET_ROWS = 4
/** Length of the step between two rows of scales, in half widths. */
const PITCH = 0.2
const DEGREE = Math.PI / 180

/** A place on the body, and which way its axes point there. */
export interface Hold {
  at: Vec3
  /** Along the body, toward the tail. */
  back: Vec3
  /** Out of the spine, away from the belly. */
  up: Vec3
  /** Toward one flank. The other flank is the opposite way. */
  side: Vec3
  half: number
  light: number
}

export const newHold = (): Hold => ({
  at: [0, 0, 0],
  back: [1, 0, 0],
  up: [0, -1, 0],
  side: [0, 0, 1],
  half: 1,
  light: 1,
})

/**
 * The one body, swept along one spine. Koi and dragon are this same rope with
 * other widths. Whoever moves it writes the places of the links and calls
 * `finish`; legs, fins, mane and head ask `hold` where to sit.
 */
export class Rope {
  readonly x = new Float32Array(LINKS)
  readonly y = new Float32Array(LINKS)
  readonly z = new Float32Array(LINKS)
  readonly half = new Float32Array(LINKS)
  /** Degrees, see `Spot.roll`. */
  readonly roll = new Float32Array(LINKS)
  readonly light = new Float32Array(LINKS)
  /** 0 painted, 1 lost in mist or water. */
  readonly lost = new Float32Array(LINKS)
  /** Rows of scales from the head to here. */
  readonly rows = new Float32Array(LINKS)
  readonly sheet = new Float32Array(LINKS * SHEET_ROWS * 4)
  /** Which way the spine runs at each link. */
  readonly tangents = new Float32Array(LINKS * 3)
  /** Length of the spine, in pixels of the drawing. */
  length = 1
  /** 0 the skin of a koi, 1 the skin of a dragon. */
  skin = 1

  finish() {
    const { x, y, z, half, rows, tangents, sheet } = this
    const last = LINKS - 1
    let far = 0
    let row = 0
    for (let i = 0; i < LINKS; i++) {
      const a = Math.max(0, i - 1)
      const b = Math.min(last, i + 1)
      const tx = (x[b] ?? 0) - (x[a] ?? 0)
      const ty = (y[b] ?? 0) - (y[a] ?? 0)
      const size = Math.hypot(tx, ty) || 1
      tangents[i * 3] = tx / size
      tangents[i * 3 + 1] = ty / size
      tangents[i * 3 + 2] = 0
      if (i > 0) {
        const step = Math.hypot(
          (x[i] ?? 0) - (x[i - 1] ?? 0),
          (y[i] ?? 0) - (y[i - 1] ?? 0)
        )
        far += step
        row += step / (PITCH * Math.max(5, half[i] ?? 5))
      }
      rows[i] = row
    }
    this.length = far
    for (let i = 0; i < LINKS; i++) {
      const tx = tangents[i * 3] ?? 1
      const ty = tangents[i * 3 + 1] ?? 0
      const angle = (this.roll[i] ?? 0) * DEGREE
      const cos = Math.cos(angle)
      const at = i * 4
      const second = (LINKS + i) * 4
      const third = (LINKS * 2 + i) * 4
      sheet[at] = x[i] ?? 0
      sheet[at + 1] = y[i] ?? 0
      sheet[at + 2] = z[i] ?? 0
      sheet[at + 3] = half[i] ?? 0
      sheet[second] = ty * cos
      sheet[second + 1] = -tx * cos
      sheet[second + 2] = Math.sin(angle)
      sheet[second + 3] = rows[i] ?? 0
      sheet[third] = tx
      sheet[third + 1] = ty
      sheet[third + 2] = this.light[i] ?? 0
      sheet[third + 3] = this.lost[i] ?? 0
    }
  }

  /** The axes at a share of the length, 0 at the head and 1 at the tail. */
  hold(share: number, into: Hold): Hold {
    const { x, y, z, half, roll, light, tangents } = this
    const place = clamp(share) * (LINKS - 1)
    const i = Math.min(LINKS - 2, Math.floor(place))
    const t = place - i
    const j = i + 1
    const read = (from: Float32Array) => mix(from[i] ?? 0, from[j] ?? 0, t)
    let tx = mix(tangents[i * 3] ?? 1, tangents[j * 3] ?? 1, t)
    let ty = mix(tangents[i * 3 + 1] ?? 0, tangents[j * 3 + 1] ?? 0, t)
    const size = Math.hypot(tx, ty) || 1
    tx /= size
    ty /= size
    const angle = read(roll) * DEGREE
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    into.at[0] = read(x)
    into.at[1] = read(y)
    into.at[2] = read(z)
    into.back[0] = tx
    into.back[1] = ty
    into.back[2] = 0
    into.up[0] = ty * cos
    into.up[1] = -tx * cos
    into.up[2] = sin
    into.side[0] = -ty * sin
    into.side[1] = tx * sin
    into.side[2] = cos
    into.half = read(half)
    into.light = read(light)
    return into
  }
}

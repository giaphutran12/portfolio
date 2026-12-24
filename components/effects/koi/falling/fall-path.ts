import { ropeAt } from '@/components/effects/koi/body/growth'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'

/** The finished pose was drawn on a sheet of this size. All of it is in its pixels. */
export const SHEET = { width: 2688, height: 1520 } as const
/** One unit of the finished body, near the eye. */
export const FULL_UNIT = 238

/**
 * The one track. It climbs the water in long bends, turns over the top, runs
 * on, and goes through every place the finished dragon lies on, tail first.
 * The head rides it, and the body is always the piece of track behind the
 * head. There is nothing else it could be, so there is always one rope.
 */
export interface Place {
  x: number
  y: number
  z: number
  /** Turn around its own length: 0 shows the back, minus is left of its way. */
  roll: number
  /** Size by distance from the eye, 1 is near. */
  perspective: number
  /** 0 painted, 1 a dry brush that hardly touches the paper. */
  faded: number
}

type Row = readonly [
  x: number,
  y: number,
  half: number,
  roll: number,
  z: number,
  faded: number,
]

/** The finished dragon, from the neck to the tip of the tail. */
// biome-ignore format: a table reads best in rows
const POSE: readonly Row[] = [
  [872, 640, 62, 112, 60, 0], [955, 586, 74, 117, 60, 0],
  [1048, 541, 84, 123, 60, 0], [1150, 506, 91, 129, 60, 0],
  [1250, 500, 95, 132, 58, 0], [1337, 512, 97, 140, 54, 0],
  [1418, 542, 99, 154, 48, 0], [1482, 598, 100, 168, 44, 0],
  [1522, 676, 100, 180, 40, 0], [1536, 768, 100, 190, 34, 0],
  [1522, 862, 100, 200, 28, 0], [1474, 946, 100, 212, 22, 0],
  [1392, 1010, 100, 222, 16, 0], [1290, 1040, 99, 230, 12, 0],
  [1190, 1064, 95, 236, 8, 0], [1085, 1090, 92, 241, 4, 0],
  [985, 1116, 91, 245, 0, 0], [880, 1138, 91, 248, -5, 0],
  [780, 1152, 93, 251, -10, 0], [680, 1146, 95, 256, -18, 0],
  [575, 1118, 97, 264, -26, 0], [480, 1080, 99, 274, -36, 0],
  [395, 1026, 100, 288, -50, 0], [318, 958, 99, 308, -66, 0],
  [256, 874, 97, 328, -86, 0], [218, 784, 95, 346, -108, 0],
  [208, 690, 92, 362, -132, 0], [232, 598, 88, 378, -160, 0],
  [286, 508, 82, 396, -190, 0], [366, 428, 75, 412, -220, 0],
  [462, 366, 70, 422, -250, 0], [566, 318, 66, 430, -280, 0],
  [676, 286, 60, 436, -310, 0.04], [788, 270, 55, 440, -340, 0.10],
  [896, 274, 50, 443, -370, 0.20], [1000, 302, 47, 446, -400, 0.32],
  [1106, 356, 46, 449, -430, 0.42], [1210, 432, 46, 452, -460, 0.46],
  [1308, 520, 46, 454, -480, 0.46], [1380, 620, 47, 455, -495, 0.46],
  [1412, 722, 48, 455, -510, 0.46], [1417, 820, 48, 455, -525, 0.46],
  [1402, 894, 49, 455, -540, 0.44], [1361, 956, 50, 455, -550, 0.42],
  [1300, 997, 51, 455, -558, 0.38], [1226, 1012, 51, 455, -565, 0.30],
  [1152, 997, 52, 455, -568, 0.22], [1091, 956, 52, 455, -570, 0.14],
  [1050, 894, 53, 455, -570, 0.08], [1035, 818, 53, 455, -568, 0.08],
  [1040, 734, 54, 455, -564, 0.12], [1064, 648, 54, 455, -557, 0.26],
  [1100, 566, 54, 455, -549, 0.40], [1138, 484, 55, 455, -540, 0.44],
  [1184, 398, 57, 455, -525, 0.26], [1250, 324, 61, 454, -505, 0.06],
  [1340, 282, 65, 453, -480, 0], [1444, 268, 69, 452, -460, 0],
  [1550, 266, 72, 451, -440, 0], [1654, 274, 74, 449, -425, 0],
  [1752, 304, 74, 446, -410, 0], [1840, 350, 73, 443, -400, 0],
  [1920, 408, 70, 441, -390, 0], [1984, 478, 66, 443, -375, 0],
  [2026, 556, 62, 449, -360, 0], [2042, 640, 61, 458, -345, 0],
  [2026, 726, 57, 468, -330, 0], [1974, 804, 50, 474, -315, 0],
  [1900, 872, 43, 474, -295, 0], [1814, 936, 40, 468, -275, 0],
  [1736, 1004, 41, 460, -255, 0], [1686, 1084, 44, 452, -235, 0],
  [1684, 1168, 44, 446, -215, 0], [1736, 1234, 40, 444, -195, 0],
  [1816, 1270, 34, 444, -175, 0], [1912, 1290, 29, 444, -155, 0],
  [2012, 1292, 26, 444, -135, 0], [2112, 1276, 22, 444, -115, 0],
  [2212, 1242, 17, 443, -95, 0], [2304, 1190, 13.5, 440, -80, 0],
  [2370, 1118, 11.5, 430, -65, 0], [2398, 1034, 10.6, 412, -55, 0],
  [2392, 952, 10, 388, -45, 0], [2392, 872, 9, 358, -35, 0],
  [2434, 804, 7.8, 330, -25, 0], [2506, 760, 6.6, 304, -15, 0],
  [2566, 706, 5.4, 284, -8, 0], [2574, 636, 4.2, 274, 0, 0],
  [2524, 588, 2.8, 270, 0, 0], [2452, 580, 1.6, 270, 0, 0],
]

const DEGREE = Math.PI / 180
/** The loops lie so much farther apart in depth than they were drawn. */
export const DEPTH = 1.8
/** Pixels between two places of the track. */
const STEP = 5
/** Size by distance at the start of the coil, and on all of the way there. */
export const FAR = 0.3

/** The climb: how far it swings to the sides, and how long one bend is. */
export const CLIMB = {
  x: 1390,
  /** Where the water lands, and where the turn begins. */
  foot: 1900,
  top: 830,
  swing: 23,
  bend: 226,
} as const
/** The turn over the top, and the line it runs along afterwards. */
const TURN = 170

const spline = (a: number, b: number, c: number, d: number, t: number) =>
  0.5 *
  (2 * b +
    (c - a) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (3 * b - a - 3 * c + d) * t * t * t)

interface Draft {
  x: number
  y: number
  z: number
  roll: number
  faded: number
  /** Half the width asked for, 0 where nothing is asked. */
  half: number
}

/** Even steps along a smooth line, and where each of the rows ended up. */
function even(rows: readonly Draft[]): { rows: Draft[]; places: number[] } {
  const out: Draft[] = []
  const places: number[] = []
  const read = (i: number) =>
    rows[clamp(i, 0, rows.length - 1)] ?? (rows[0] as Draft)
  let far = 0
  let next = 0
  for (let i = 0; i < rows.length - 1; i++) {
    const [a, b, c, d] = [read(i - 1), read(i), read(i + 1), read(i + 2)]
    places.push(out.length)
    const steps = Math.max(2, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 2))
    let { x, y } = b
    for (let step = 1; step <= steps; step++) {
      const t = step / steps
      const toX = spline(a.x, b.x, c.x, d.x, t)
      const toY = spline(a.y, b.y, c.y, d.y, t)
      const gap = Math.hypot(toX - x, toY - y)
      while (next <= far + gap && gap > 0) {
        const part = (next - far) / gap
        const at = (step - 1 + part) / steps
        out.push({
          x: mix(x, toX, part),
          y: mix(y, toY, part),
          z: spline(a.z, b.z, c.z, d.z, at),
          roll: mix(b.roll, c.roll, at),
          faded: mix(b.faded, c.faded, at),
          half:
            b.half && c.half ? spline(a.half, b.half, c.half, d.half, at) : 0,
        })
        next += STEP
      }
      far += gap
      x = toX
      y = toY
    }
  }
  places.push(out.length - 1)
  return { rows: out, places }
}

/** The way out of the pose: on past the eye, and down. */
// biome-ignore format: a table reads best in rows
const EXIT: readonly (readonly [number, number, number])[] = [
  [784, 696, 112], [684, 764, 114], [566, 852, 118], [448, 968, 118],
  [360, 1110, 112], [322, 1270, 102], [352, 1430, 92], [450, 1566, 84],
  [604, 1650, 80], [790, 1690, 80], [1000, 1696, 80], [1220, 1680, 80],
  [1440, 1664, 80], [1660, 1660, 80], [1880, 1664, 80], [2100, 1680, 80],
]

function draftOf(): { rows: Draft[]; tip: number; neck: number } {
  const rows: Draft[] = []
  const push = (x: number, y: number, z: number, roll = -90) =>
    rows.push({ x, y, z, roll: roll * DEGREE, faded: 0, half: 0 })
  const { x, foot, top } = CLIMB
  for (let y = foot + 900; y > top; y -= 60) push(x, y, 0)
  for (let i = 0; i <= 8; i++) {
    const turn = (i / 8) * (Math.PI / 2)
    push(x + TURN * (1 - Math.cos(turn)), top - TURN * Math.sin(turn), 0)
  }
  const end = POSE.at(-1)
  if (!end) throw new Error('no pose')
  const fromX = x + TURN
  const fromY = top - TURN
  for (let i = 1; i < 12; i++) {
    const t = i / 12
    const wave = Math.sin(t * Math.PI * 2) * 34 * Math.sin(t * Math.PI)
    push(mix(fromX, end[0], t), mix(fromY, end[1], rise(0, 1, t)) + wave, 0)
  }
  const back = [...POSE].reverse()
  const tipRow = rows.length
  for (const [px, py, half, roll, z, faded] of back) {
    rows.push({ x: px, y: py, z, roll: (roll - 360) * DEGREE, faded, half })
  }
  const neckRow = rows.length - 1
  for (const [px, py, roll] of EXIT) push(px, py, 70, roll - 360)
  const { rows: all, places } = even(rows)
  return { rows: all, tip: places[tipRow] ?? 0, neck: places[neckRow] ?? 0 }
}

export class FallPath {
  readonly count: number
  /** Index of the tip of the tail and of the neck in the finished pose. */
  readonly tip: number
  readonly neck: number
  readonly x: Float64Array
  readonly y: Float64Array
  readonly z: Float64Array
  readonly roll: Float64Array
  readonly perspective: Float64Array
  readonly faded: Float64Array
  /**
   * Turn of the head at each place. It follows the body until the last bend.
   * There it goes over its back, so nobody ever sees it from below.
   */
  face: Float64Array
  /** Distance ridden, in pixels of something near the eye. */
  readonly far: Float64Array
  /** Length of the finished body, in units. */
  length = 1
  /** Half the width the drawing asks for, 0 where it asks nothing. */
  readonly halves: Float64Array
  /** How strongly the climb swings to the sides at each place. */
  private swing: Float64Array
  /** The track before this one swings, and its length changes with that. */
  private calm = 0
  phase = 0

  constructor() {
    const { rows, tip, neck } = draftOf()
    const count = rows.length
    this.count = count
    this.tip = tip
    this.neck = neck
    const column = (read: (row: Draft, i: number) => number) =>
      Float64Array.from(rows, read)
    this.x = column(({ x }) => x)
    this.y = column(({ y }) => y)
    this.z = column(({ z }) => z * DEPTH)
    this.roll = column(({ roll }) => roll)
    this.faded = column(({ faded }) => faded)
    this.even()
    this.perspective = new Float64Array(count).fill(FAR)
    this.halves = column(({ half }) => half)
    this.face = this.roll
    this.far = new Float64Array(count)
    const { top } = CLIMB
    this.swing = column(({ y }) => rise(top + 10, top + 190, y))
    this.calm = this.swing.indexOf(0)
    this.swing.fill(0, this.calm)
    this.measure()
  }

  /** The rest of the work, in small slices. */
  *finish(): Generator<void> {
    for (let round = 0; round < 9; round++) {
      this.size()
      yield
    }
    const { far, neck, tip } = this
    this.length = ((far[neck] ?? 0) - (far[tip] ?? 0)) / FULL_UNIT
    this.turnFace()
    this.flow(0)
  }

  /** Sizes by distance, so the finished body has the widths of the drawing. */
  private size() {
    const { count, far, perspective, neck, tip, halves } = this
    {
      const whole = (far[neck] ?? 0) - (far[tip] ?? 0)
      for (let i = 0; i < count; i++) {
        const share = ((far[neck] ?? 0) - (far[i] ?? 0)) / whole
        const half = halves[i] ?? 0
        if (!half || share < 0 || share > 1) continue
        perspective[i] = clamp(
          half / (FULL_UNIT * Math.max(0.05, ropeAt(share))),
          0.16,
          1
        )
      }
      const last = perspective[neck] ?? 1
      for (let i = neck + 1; i < count; i++) {
        perspective[i] = mix(last, last * 1.16, rise(neck, neck + 260, i))
      }
      const first = perspective[tip] ?? FAR
      for (let i = 0; i < tip; i++) {
        perspective[i] = mix(FAR, first, rise(tip - 60, tip, i))
      }
      this.soften(24)
      this.measure()
    }
  }

  private turnFace() {
    const { count } = this
    this.face = this.roll.slice()
    const from = this.nearest(1240, 1052)
    const to = this.nearest(1300, 505)
    const start = this.roll[from] ?? 0
    for (let i = from; i < count; i++) {
      const last = (this.roll[Math.max(i, to)] ?? 0) + Math.PI * 2
      this.face[i] = mix(start, last, rise(from, to, i))
    }
  }

  /** Takes the last small kinks out of the drawn line. */
  private even() {
    const { x, y, tip, count } = this
    for (const line of [x, y]) {
      for (let round = 0; round < 3; round++) {
        const was = line.slice()
        for (let i = 8; i < count - 24; i++) {
          const reach = Math.round(mix(4, 15, rise(tip + 150, tip + 420, i)))
          let sum = 0
          for (let k = -reach; k <= reach; k++) sum += was[i + k] ?? 0
          line[i] = sum / (reach * 2 + 1)
        }
      }
    }
  }

  /** Sizes change slowly along the way. */
  private soften(reach: number) {
    const { perspective, count } = this
    const sums = new Float64Array(count + 1)
    for (let i = 0; i < count; i++) {
      sums[i + 1] = (sums[i] ?? 0) + (perspective[i] ?? 0)
    }
    for (let i = 0; i < count; i++) {
      const a = Math.max(0, i - reach)
      const b = Math.min(count, i + reach + 1)
      perspective[i] = ((sums[b] ?? 0) - (sums[a] ?? 0)) / (b - a)
    }
  }

  private measure() {
    const { far, perspective, x, y } = this
    for (let i = 1; i < this.count; i++) {
      const gap = Math.hypot(
        (x[i] ?? 0) - (x[i - 1] ?? 0),
        (y[i] ?? 0) - (y[i - 1] ?? 0)
      )
      far[i] =
        (far[i - 1] ?? 0) +
        gap / (((perspective[i] ?? 1) + (perspective[i - 1] ?? 1)) / 2)
    }
  }

  private aside(i: number): number {
    return (
      (this.swing[i] ?? 0) *
      CLIMB.swing *
      Math.sin(((this.y[i] ?? 0) / CLIMB.bend) * 2 * Math.PI + this.phase)
    )
  }

  /**
   * Where the bends of the climb are now. The water carries them down past the
   * animal, and the way it swims is measured along the bends.
   */
  flow(phase: number) {
    this.phase = phase
    const { far, perspective, x, y } = this
    let last = (x[this.calm] ?? 0) + this.aside(this.calm)
    for (let i = this.calm - 1; i >= 0; i--) {
      const here = (x[i] ?? 0) + this.aside(i)
      const gap = Math.hypot(here - last, (y[i] ?? 0) - (y[i + 1] ?? 0))
      far[i] =
        (far[i + 1] ?? 0) -
        gap / (((perspective[i] ?? 1) + (perspective[i + 1] ?? 1)) / 2)
      last = here
    }
  }

  /** Index and share between two places, at a distance ridden. */
  private find(distance: number): number {
    const { far, count } = this
    let low = 0
    let high = count - 1
    while (high - low > 1) {
      const half = (low + high) >> 1
      if ((far[half] ?? 0) <= distance) low = half
      else high = half
    }
    const start = far[low] ?? 0
    return low + clamp((distance - start) / ((far[high] ?? 0) - start || 1))
  }

  read(distance: number, into: Place): Place {
    const place = this.find(distance)
    const i = Math.min(this.count - 2, Math.floor(place))
    const t = place - i
    const at = (from: Float64Array) => mix(from[i] ?? 0, from[i + 1] ?? 0, t)
    into.y = at(this.y)
    into.x = at(this.x) + mix(this.aside(i), this.aside(i + 1), t)
    into.z = at(this.z)
    into.roll = at(this.roll)
    into.perspective = at(this.perspective)
    into.faded = at(this.faded)
    return into
  }

  /** Turn of the head when it is here. */
  faceAt(distance: number): number {
    const place = this.find(distance)
    const i = Math.min(this.count - 2, Math.floor(place))
    return mix(this.face[i] ?? 0, this.face[i + 1] ?? 0, place - i)
  }

  /** Distance ridden at a share of the way through the pose, on the sheet. */
  coilAt(share: number): number {
    return this.farAt(mix(this.tip, this.neck, clamp(share)))
  }

  private farAt(place: number): number {
    const i = Math.min(this.count - 2, Math.floor(place))
    return mix(this.far[i] ?? 0, this.far[i + 1] ?? 0, place - i)
  }

  distanceAt(index: number) {
    return this.far[Math.round(clamp(index, 0, this.count - 1))] ?? 0
  }

  /** Distance ridden to the place on the climb at this height. */
  climbTo(y: number) {
    let i = 0
    while (i < this.tip && (this.y[i] ?? 0) > y) i++
    return this.far[i] ?? 0
  }

  /** The place of the finished pose nearest to a spot on the sheet. */
  nearest(x: number, y: number): number {
    let best = this.neck
    let least = Number.POSITIVE_INFINITY
    for (let i = this.tip; i <= this.neck; i++) {
      const gap = Math.hypot((this.x[i] ?? 0) - x, (this.y[i] ?? 0) - y)
      if (gap < least) {
        least = gap
        best = i
      }
    }
    return best
  }

  /** Where the four legs sit, as shares of the body from the neck. */
  seats(): number[] {
    const { far, neck, tip } = this
    const whole = (far[neck] ?? 0) - (far[tip] ?? 0)
    return LEG_SPOTS.map(([x, y]) => {
      const i = this.nearest(x, y)
      return ((far[neck] ?? 0) - (far[i] ?? 0)) / whole
    })
  }
}

/** Places on the body next to the four hips of the drawing. */
const LEG_SPOTS: readonly (readonly [number, number])[] = [
  [1190, 1064],
  [1500, 690],
  [1900, 392],
  [2010, 760],
]

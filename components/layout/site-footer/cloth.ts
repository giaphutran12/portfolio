/** Points along the flag from the pole, and points down it. */
export const ACROSS = 24
export const DOWN = 17
/** How long the flag is. Its height is 1. */
export const LENGTH = 0.86
/** The pole leans: so much further right for each height further down. */
export const LEAN = 0.036
/** The rows tied to the pole. Below the last one the cloth is loose. */
export const TIED = [0, 2, 4, 6, 8] as const
/** The lower corner has only a slack cord to the pole, so long. */
export const CORD = 0.2
export const CORD_AT = { x: LEAN * 1.02, y: 1.02 } as const

const STEP = 1 / 240
const MOST_STEPS = 12
const ROUNDS = 5
const WEIGHT = 5
const WIND = 6.2
/** The wind blows along the picture and a little into it. */
const HEADING = { x: -0.85, z: -0.53 } as const
/** How hard wind pushes on a face, and how much it drags along one. */
const PUSH = 5
const RUB = 1.15
const KEEP = 0.9975
/** Linen gives so much and no more. */
const MOST_STRETCH = 1.05
const NUMBERS = 3
const POINTS = ACROSS * DOWN

export const at = (across: number, down: number) => down * ACROSS + across

interface Threads {
  a: Uint16Array
  b: Uint16Array
  rest: Float32Array
  pull: Float32Array
}

/** Stiff along the threads, softer on the slant, softest against a fold. */
const TIES = [
  { right: 1, below: 1, pull: 0.6 },
  { right: -1, below: 1, pull: 0.6 },
  { right: 2, below: 0, pull: 0.05 },
  { right: 0, below: 2, pull: 0.05 },
  { right: 0, below: 1, pull: 1 },
  { right: 1, below: 0, pull: 1 },
] as const

function weave(): Threads {
  const wide = LENGTH / (ACROSS - 1)
  const high = 1 / (DOWN - 1)
  const all: { a: number; b: number; rest: number; pull: number }[] = []
  for (const { right, below, pull } of TIES) {
    for (let down = 0; down + below < DOWN; down++) {
      for (let across = 0; across < ACROSS; across++) {
        const other = across + right
        if (other < 0 || other >= ACROSS) continue
        all.push({
          a: at(across, down),
          b: at(other, down + below),
          rest: Math.hypot(right * wide, below * high),
          pull,
        })
      }
    }
  }
  return {
    a: Uint16Array.from(all, ({ a }) => a * NUMBERS),
    b: Uint16Array.from(all, ({ b }) => b * NUMBERS),
    rest: Float32Array.from(all, ({ rest }) => rest),
    pull: Float32Array.from(all, ({ pull }) => pull),
  }
}

/** An even number from -1 to 1 for every corner of a grid. */
function dice(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n + Math.imul(z, 1274126177), 1103515245)
  n = Math.imul(n ^ (n >>> 15), 2246822519)
  return ((n ^ (n >>> 13)) >>> 0) / 2147483648 - 1
}

const mix = (a: number, b: number, share: number) => a + (b - a) * share
const ease = (share: number) => share * share * (3 - 2 * share)

/** Air that turns this way and that, without a pattern. */
function eddy(x: number, y: number, z: number): number {
  const left = Math.floor(x)
  const top = Math.floor(y)
  const near = Math.floor(z)
  const u = ease(x - left)
  const v = ease(y - top)
  const plane = (depth: number) =>
    mix(
      mix(dice(left, top, depth), dice(left + 1, top, depth), u),
      mix(dice(left, top + 1, depth), dice(left + 1, top + 1, depth), u),
      v
    )
  return mix(plane(near), plane(near + 1), ease(z - near))
}

/** How strong the wind is: gusts, and a lull now and then. */
export const gustAt = (time: number) =>
  Math.max(
    0.12,
    0.86 + 0.75 * eddy(time * 0.36, 3.5, 0) + 0.2 * eddy(time * 1.3, 8.5, 0)
  )

/**
 * A flag as real cloth: a net of points that wind and weight pull on, tied to
 * the pole at x = 0 by its upper half. x runs to the right, y down, z towards
 * the viewer.
 */
export class Cloth {
  /** What to draw: where every point is right now, and the way it faces. */
  readonly points = new Float32Array(POINTS * NUMBERS)
  readonly normals = new Float32Array(POINTS * NUMBERS)
  private readonly now = new Float32Array(POINTS * NUMBERS)
  private readonly before = new Float32Array(POINTS * NUMBERS)
  private readonly isFree = new Uint8Array(POINTS).fill(1)
  private readonly threads = weave()
  private time = 0
  private owed = 0
  private readonly settling = this.settle()

  constructor() {
    for (let down = 0; down < DOWN; down++) {
      for (let across = 0; across < ACROSS; across++) this.lay(across, down)
    }
    for (const down of TIED) this.isFree[at(0, down)] = 0
    this.before.set(this.now)
    this.show()
  }

  private lay(across: number, down: number) {
    const i = at(across, down) * NUMBERS
    const far = (across / (ACROSS - 1)) * LENGTH
    const low = down / (DOWN - 1)
    this.now[i] = low * LEAN - far * 0.9
    this.now[i + 1] = low + far * 0.2
    this.now[i + 2] = -far * 0.3
  }

  /** It has to blow for a while first, a little in every picture. */
  private *settle(): Generator<void> {
    for (let i = 0; i < 30; i++) {
      for (let k = 0; k < 24; k++) this.step()
      yield
    }
    this.show()
  }

  /** Goes on with that. True once it hangs as it should. */
  isSettled(): boolean {
    return this.settling.next().done === true
  }

  /** Moves the cloth on. A long pause counts as a short one. */
  move(seconds: number) {
    while (!this.isSettled());
    this.owed = Math.min(this.owed + seconds, STEP * MOST_STEPS)
    while (this.owed >= STEP) {
      this.owed -= STEP
      this.step()
    }
    this.show()
  }

  /** Between two steps, by the time that has passed since the last one. */
  private show() {
    const { points, now, before, owed } = this
    const share = owed / STEP
    for (let i = 0; i < points.length; i++) {
      points[i] = mix(before[i] as number, now[i] as number, share)
    }
    this.turnNormals(points)
  }

  private step() {
    this.time += STEP
    this.turnNormals(this.now)
    this.blow()
    for (let round = 0; round < ROUNDS; round++) {
      this.holdCord()
      this.holdThreads(round % 2 === 0)
    }
    this.holdLength()
  }

  private blow() {
    const { now, before, normals, time } = this
    const strength = WIND * gustAt(time)
    const square = STEP * STEP
    for (let point = 0; point < POINTS; point++) {
      if (!this.isFree[point]) continue
      const i = point * NUMBERS
      const x = now[i] as number
      const y = now[i + 1] as number
      const z = now[i + 2] as number
      const goneX = (x - (before[i] as number)) * KEEP
      const goneY = (y - (before[i + 1] as number)) * KEEP
      const goneZ = (z - (before[i + 2] as number)) * KEEP
      const along = x + time * WIND * 0.62
      const swirl =
        eddy(along * 2.1, y * 1.3 + x * 0.5, time * 0.9) * 0.62 +
        eddy(along * 4.6, y * 2.4 + 40, time * 1.7) * 0.34
      const lift = eddy(along * 1.7, y * 1.1 + 80, time * 0.8) * 0.3
      const windX = strength * HEADING.x - goneX / STEP
      const windY = strength * lift - goneY / STEP
      const windZ = strength * (HEADING.z + swirl) - goneZ / STEP
      const nx = normals[i] as number
      const ny = normals[i + 1] as number
      const nz = normals[i + 2] as number
      const against = (nx * windX + ny * windY + nz * windZ) * (PUSH - RUB)
      before[i] = x
      before[i + 1] = y
      before[i + 2] = z
      now[i] = x + goneX + (nx * against + windX * RUB) * square
      now[i + 1] = y + goneY + (ny * against + windY * RUB + WEIGHT) * square
      now[i + 2] = z + goneZ + (nz * against + windZ * RUB) * square
    }
  }

  /** The cord only pulls once it is tight. */
  private holdCord() {
    const { now } = this
    const i = at(0, DOWN - 1) * NUMBERS
    const x = (now[i] as number) - CORD_AT.x
    const y = (now[i + 1] as number) - CORD_AT.y
    const z = now[i + 2] as number
    const long = Math.hypot(x, y, z)
    if (long <= CORD) return
    const share = CORD / long
    now[i] = CORD_AT.x + x * share
    now[i + 1] = CORD_AT.y + y * share
    now[i + 2] = z * share
  }

  /** The last word: no thread is longer than linen goes, counted from the pole. */
  private holdLength() {
    const { now, isFree } = this
    const most = (LENGTH / (ACROSS - 1)) * MOST_STRETCH
    for (let point = 0; point < POINTS - 1; point++) {
      const next = point + 1
      if (next % ACROSS === 0 || !isFree[next]) continue
      const i = point * NUMBERS
      const k = next * NUMBERS
      const x = (now[k] as number) - (now[i] as number)
      const y = (now[k + 1] as number) - (now[i + 1] as number)
      const z = (now[k + 2] as number) - (now[i + 2] as number)
      const long = Math.sqrt(x * x + y * y + z * z)
      if (long <= most) continue
      const share = most / long
      now[k] = (now[i] as number) + x * share
      now[k + 1] = (now[i + 1] as number) + y * share
      now[k + 2] = (now[i + 2] as number) + z * share
    }
  }

  /** Now from the pole outwards, now back to it: that spreads a pull fastest. */
  private holdThreads(isOutwards: boolean) {
    const { now, isFree } = this
    const { a, b, rest, pull } = this.threads
    const last = rest.length - 1
    for (let turn = 0; turn <= last; turn++) {
      const thread = isOutwards ? turn : last - turn
      const i = a[thread] as number
      const k = b[thread] as number
      const freeA = isFree[i / NUMBERS] as number
      const freeB = isFree[k / NUMBERS] as number
      if (freeA + freeB === 0) continue
      const x = (now[k] as number) - (now[i] as number)
      const y = (now[k + 1] as number) - (now[i + 1] as number)
      const z = (now[k + 2] as number) - (now[i + 2] as number)
      const long = Math.sqrt(x * x + y * y + z * z) || 1
      const off =
        ((1 - (rest[thread] as number) / long) * (pull[thread] as number)) /
        (freeA + freeB)
      now[i] = (now[i] as number) + x * off * freeA
      now[i + 1] = (now[i + 1] as number) + y * off * freeA
      now[i + 2] = (now[i + 2] as number) + z * off * freeA
      now[k] = (now[k] as number) - x * off * freeB
      now[k + 1] = (now[k + 1] as number) - y * off * freeB
      now[k + 2] = (now[k + 2] as number) - z * off * freeB
    }
  }

  private turnNormals(points: Float32Array) {
    const { normals } = this
    for (let down = 0; down < DOWN; down++) {
      const above = Math.max(down - 1, 0)
      const below = Math.min(down + 1, DOWN - 1)
      for (let across = 0; across < ACROSS; across++) {
        const far = at(Math.min(across + 1, ACROSS - 1), down) * NUMBERS
        const near = at(Math.max(across - 1, 0), down) * NUMBERS
        const high = at(across, above) * NUMBERS
        const low = at(across, below) * NUMBERS
        const ax = (points[near] as number) - (points[far] as number)
        const ay = (points[near + 1] as number) - (points[far + 1] as number)
        const az = (points[near + 2] as number) - (points[far + 2] as number)
        const bx = (points[low] as number) - (points[high] as number)
        const by = (points[low + 1] as number) - (points[high + 1] as number)
        const bz = (points[low + 2] as number) - (points[high + 2] as number)
        const nx = ay * bz - az * by
        const ny = az * bx - ax * bz
        const nz = ax * by - ay * bx
        const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
        const i = at(across, down) * NUMBERS
        normals[i] = nx / long
        normals[i + 1] = ny / long
        normals[i + 2] = nz / long
      }
    }
  }
}

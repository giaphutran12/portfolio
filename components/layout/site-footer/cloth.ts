/** Points along the flag from the pole, and points down it. */
export const ACROSS = 22
export const DOWN = 18
/** How long the flag is. Its height is 1. */
export const LENGTH = 0.9

const STEP = 1 / 120
const MOST_STEPS = 6
const ROUNDS = 7
const GRAVITY = 3.4
const WIND = 5
const DRAG = 7
const KEEP = 0.994
/** Low at the pole there is so much more cloth than it needs, and it billows. */
const SLACK = 0.3
/** And the wind catches it so much harder there. */
const CATCH = 2

interface Thread {
  a: number
  b: number
  rest: number
  pull: number
}

const at = (across: number, down: number) => (down * ACROSS + across) * 3

/** 1 at the lower end of the pole, 0 along the top and at the loose end. */
const looseAt = (across: number, down: number) =>
  (down / (DOWN - 1)) ** 2 * (1 - across / (ACROSS - 1))

function weave(): Thread[] {
  const wide = LENGTH / (ACROSS - 1)
  const high = 1 / (DOWN - 1)
  const threads: Thread[] = []
  const tie = (
    [across, down]: [number, number],
    [right, below]: [number, number],
    pull: number
  ) => {
    if (across + right >= ACROSS || across + right < 0) return
    if (down + below >= DOWN) return
    threads.push({
      a: at(across, down),
      b: at(across + right, down + below),
      rest: Math.hypot(
        right * wide * (1 + SLACK * looseAt(across, down)),
        below * high
      ),
      pull,
    })
  }
  for (let down = 0; down < DOWN; down++) {
    for (let across = 0; across < ACROSS; across++) {
      const from: [number, number] = [across, down]
      tie(from, [1, 0], 1)
      tie(from, [0, 1], 1)
      tie(from, [1, 1], 0.4)
      tie(from, [-1, 1], 0.4)
      tie(from, [2, 0], 0.06)
      tie(from, [0, 2], 0.12)
    }
  }
  return threads
}

/** How much of a correction one end of a thread takes. */
function shareOf(isHeld: boolean, isOtherHeld: boolean): number {
  if (isHeld) return 0
  return isOtherHeld ? 1 : 0.5
}

/**
 * A flag as real cloth: a net of points, held along the pole at x = 0, that
 * wind and weight pull on. x runs to the right, y down, z towards the viewer.
 */
export class Cloth {
  readonly points = new Float32Array(ACROSS * DOWN * 3)
  readonly normals = new Float32Array(ACROSS * DOWN * 3)
  /** Where every point hangs on average, and which way it faces there. */
  readonly usual = new Float32Array(ACROSS * DOWN * 3)
  readonly facing = new Float32Array(ACROSS * DOWN * 3)
  private readonly before = new Float32Array(ACROSS * DOWN * 3)
  private readonly threads = weave()
  private time = 0
  private owed = 0
  private readonly settling = this.settle()

  constructor() {
    for (let down = 0; down < DOWN; down++) {
      for (let across = 0; across < ACROSS; across++) {
        const i = at(across, down)
        const loose = across / (ACROSS - 1)
        this.points[i] = 0 - loose * LENGTH * 0.94
        this.points[i + 1] = down / (DOWN - 1) + loose * 0.1
        this.points[i + 2] = Math.sin(loose * 7) * 0.08 * loose
      }
    }
    this.before.set(this.points)
    this.turnNormals()
  }

  /** It has to hang and blow for a while first, a little in every picture. */
  private *settle(): Generator<void> {
    for (let i = 0; i < 12; i++) {
      this.advance(1 / 12)
      yield
    }
    this.usual.set(this.points)
    this.facing.set(this.normals)
    for (let i = 0; i < 66; i++) {
      this.advance(1 / 60, 1.5)
      if (i % 5 === 4) yield
    }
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
    this.turnNormals()
    this.learn(seconds, 12)
  }

  private advance(seconds: number, memory = 0) {
    for (let t = 0; t < seconds; t += STEP) this.step()
    this.turnNormals()
    if (memory > 0) this.learn(seconds, memory)
  }

  /** The average of the last so many seconds. */
  private learn(seconds: number, memory: number) {
    const { points, normals, usual, facing } = this
    const share = 1 - Math.exp(-seconds / memory)
    for (let i = 0; i < points.length; i++) {
      const where = usual[i] as number
      const way = facing[i] as number
      usual[i] = where + ((points[i] as number) - where) * share
      facing[i] = way + ((normals[i] as number) - way) * share
    }
  }

  private step() {
    this.time += STEP
    if (Math.round(this.time / STEP) % 2 === 0) this.turnNormals()
    this.blow()
    for (let round = 0; round < ROUNDS; round++) this.hold()
  }

  private blow() {
    const { points, before, normals, time } = this
    const gust =
      1 + 0.24 * Math.sin(time * 1.1) + 0.16 * Math.sin(time * 2.7 + 1)
    for (let down = 0; down < DOWN; down++) {
      for (let across = 1; across < ACROSS; across++) {
        const i = at(across, down)
        const x = points[i] as number
        const y = points[i + 1] as number
        const z = points[i + 2] as number
        const speedX = (x - (before[i] as number)) / STEP
        const speedY = (y - (before[i + 1] as number)) / STEP
        const speedZ = (z - (before[i + 2] as number)) / STEP
        const swirl =
          Math.sin(x * 10.5 + time * 15 + y * 2.2) * 4.6 +
          Math.sin(x * 5.3 + time * 8.2 - y * 3.1) * 2.6
        const windX = -WIND * gust - speedX
        const windY = Math.sin(time * 1.9 + x * 2) * 0.5 - speedY
        const caught = 1 + CATCH * looseAt(across, down)
        const windZ = swirl * gust * caught - speedZ
        const nx = normals[i] as number
        const ny = normals[i + 1] as number
        const nz = normals[i + 2] as number
        const push = (nx * windX + ny * windY + nz * windZ) * DRAG
        const square = STEP * STEP
        before[i] = x
        before[i + 1] = y
        before[i + 2] = z
        points[i] = x + speedX * STEP * KEEP + (nx * push - 2.4) * square
        points[i + 1] =
          y + speedY * STEP * KEEP + (ny * push + GRAVITY) * square
        points[i + 2] = z + speedZ * STEP * KEEP + nz * push * square
      }
    }
  }

  private hold() {
    const { points } = this
    for (const { a, b, rest, pull } of this.threads) {
      const x = (points[b] as number) - (points[a] as number)
      const y = (points[b + 1] as number) - (points[a + 1] as number)
      const z = (points[b + 2] as number) - (points[a + 2] as number)
      const long = Math.hypot(x, y, z) || rest
      const isHeldA = a % (ACROSS * 3) === 0
      const isHeldB = b % (ACROSS * 3) === 0
      if (isHeldA && isHeldB) continue
      const off = ((long - rest) / long) * pull
      const shareA = shareOf(isHeldA, isHeldB)
      const shareB = shareOf(isHeldB, isHeldA)
      points[a] = (points[a] as number) + x * off * shareA
      points[a + 1] = (points[a + 1] as number) + y * off * shareA
      points[a + 2] = (points[a + 2] as number) + z * off * shareA
      points[b] = (points[b] as number) - x * off * shareB
      points[b + 1] = (points[b + 1] as number) - y * off * shareB
      points[b + 2] = (points[b + 2] as number) - z * off * shareB
    }
  }

  private turnNormals() {
    const { points, normals } = this
    const gap = (from: number, to: number, axis: number) =>
      (points[to + axis] as number) - (points[from + axis] as number)
    for (let down = 0; down < DOWN; down++) {
      for (let across = 0; across < ACROSS; across++) {
        const left = at(Math.min(across + 1, ACROSS - 1), down)
        const right = at(Math.max(across - 1, 0), down)
        const above = at(across, Math.max(down - 1, 0))
        const below = at(across, Math.min(down + 1, DOWN - 1))
        const ax = gap(left, right, 0)
        const ay = gap(left, right, 1)
        const az = gap(left, right, 2)
        const bx = gap(above, below, 0)
        const by = gap(above, below, 1)
        const bz = gap(above, below, 2)
        const nx = ay * bz - az * by
        const ny = az * bx - ax * bz
        const nz = ax * by - ay * bx
        const long = Math.hypot(nx, ny, nz) || 1
        const i = at(across, down)
        normals[i] = nx / long
        normals[i + 1] = ny / long
        normals[i + 2] = nz / long
      }
    }
  }
}

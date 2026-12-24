import { clamp, mix, type Point } from '@/components/effects/koi/shared/numbers'

const CELLS = 760
const PACE = 11
const ROUNDS = 10
const FEEDS = 1.1
const HOLDS = 16
const SWIRL = 7
const FASTEST = 2.6

const slope = (field: Float32Array, at: number, stride: number) =>
  ((field[at + stride] ?? 0) - (field[at - stride] ?? 0)) / 2

interface WindowArea {
  width: number
  height: number
  top: number
}

interface Bulk extends Point {
  solid: number
}

export class WindField {
  private wide = 0
  private high = 0
  grain = 1
  private sky: WindowArea = { width: 1, height: 1, top: 0 }
  private u = new Float32Array(0)
  private v = new Float32Array(0)
  private inside: readonly number[] = []
  private wellInside: readonly number[] = []
  private last: Point[] = []
  private time = 0

  over(sky: WindowArea) {
    const isSame =
      this.sky.width === sky.width && this.sky.height === sky.height
    this.sky = sky
    if (isSame && this.wide > 0) return
    this.grain = Math.sqrt((sky.width * sky.height) / CELLS)
    this.wide = Math.ceil(sky.width / this.grain) + 2
    this.high = Math.ceil(sky.height / this.grain) + 2
    const size = this.wide * this.high
    const { x, y } = this.wind(0.5)
    this.u = new Float32Array(size).fill(x)
    this.v = new Float32Array(size).fill(y)
    this.inside = this.cellsInside(1)
    this.wellInside = this.cellsInside(2)
    this.last = []
  }

  private wind(share: number): Point {
    const { time } = this
    const gust =
      0.72 +
      0.3 * Math.sin(time * 0.53 + share * 2.4) +
      0.22 * Math.sin(time * 1.31 + share * 5.1 + 1.7) +
      0.12 * Math.sin(time * 2.9 - share * 8.3)
    const lift =
      0.34 * Math.sin(time * 0.41 + share * 3.6 + 0.6) +
      0.2 * Math.sin(time * 1.07 - share * 6.2)
    return { x: gust, y: lift - 0.12 }
  }

  step(seconds: number, bodies: readonly Bulk[]) {
    if (this.wide === 0 || seconds <= 0) return
    this.time += seconds
    this.feed(seconds)
    this.turn(seconds)
    this.block(seconds, bodies)
    this.even()
    this.drift(seconds)
  }

  at(x: number, y: number): Point {
    const { grain, sky } = this
    const gx = x / grain + 0.5
    const gy = (y - sky.top) / grain + 0.5
    return { x: this.read(this.u, gx, gy), y: this.read(this.v, gx, gy) }
  }

  private read(field: Float32Array, gx: number, gy: number): number {
    const { wide, high } = this
    const x = clamp(gx, 0, wide - 1.001)
    const y = clamp(gy, 0, high - 1.001)
    const i = Math.floor(x)
    const j = Math.floor(y)
    const s = x - i
    const t = y - j
    const at = j * wide + i
    const a = field[at] ?? 0
    const b = field[at + 1] ?? 0
    const c = field[at + wide] ?? 0
    const d = field[at + wide + 1] ?? 0
    return mix(mix(a, b, s), mix(c, d, s), t)
  }

  private cellsInside(margin: number): number[] {
    const { wide, high } = this
    const cells: number[] = []
    for (let j = margin; j < high - margin; j++) {
      for (let i = margin; i < wide - margin; i++) cells.push(j * wide + i)
    }
    return cells
  }

  private take(at: number, { x, y }: Point, share: number) {
    const { u, v } = this
    u[at] = mix(u[at] ?? 0, x, share)
    v[at] = mix(v[at] ?? 0, y, share)
  }

  private feed(seconds: number) {
    const { wide, high } = this
    const share = 1 - Math.exp(-seconds * FEEDS)
    for (let j = 0; j < high; j++) {
      const wind = this.wind(j / (high - 1))
      const isEdgeRow = j === 0 || j === high - 1
      for (let i = 0; i < wide; i++) {
        const isEdge = isEdgeRow || i === 0 || i === wide - 1
        this.take(j * wide + i, wind, isEdge ? 1 : share)
      }
    }
  }

  private turn(seconds: number) {
    const { wide, u, v } = this
    const spin = new Float32Array(u.length)
    for (const at of this.inside) {
      spin[at] = slope(v, at, 1) - slope(u, at, wide)
    }
    const strength = (at: number) => Math.abs(spin[at] ?? 0)
    for (const at of this.wellInside) {
      const dx = strength(at + 1) - strength(at - 1)
      const dy = strength(at + wide) - strength(at - wide)
      const size = Math.hypot(dx, dy) + 1e-4
      const push = ((spin[at] ?? 0) * SWIRL * seconds) / size
      u[at] = clamp((u[at] ?? 0) + dy * push, -FASTEST, FASTEST)
      v[at] = clamp((v[at] ?? 0) - dx * push, -FASTEST, FASTEST)
    }
  }

  private block(seconds: number, bodies: readonly Bulk[]) {
    const { sky } = this
    const last = this.last.length === bodies.length ? this.last : []
    const share = 1 - Math.exp(-seconds * HOLDS)
    this.last = bodies.map(({ x, y, solid }, k) => {
      const here = { x, y: y - sky.top }
      this.pushAir(seconds, here, last[k] ?? here, share * solid)
      return here
    })
  }

  private pushAir(seconds: number, here: Point, before: Point, share: number) {
    const { wide, high, grain } = this
    const i = Math.round(here.x / grain + 0.5)
    const j = Math.round(here.y / grain + 0.5)
    const isInside = i >= 1 && j >= 1 && i <= wide - 2 && j <= high - 2
    if (!isInside) return
    const cell = seconds * grain * PACE
    const x = clamp((here.x - before.x) / cell, -2, 2)
    const y = clamp((here.y - before.y) / cell, -2, 2)
    this.take(j * wide + i, { x, y }, share)
  }

  private even() {
    const { wide, u, v } = this
    const press = new Float32Array(u.length)
    for (let round = 0; round < ROUNDS; round++) {
      for (const at of this.inside) {
        const around =
          (press[at - 1] ?? 0) +
          (press[at + 1] ?? 0) +
          (press[at - wide] ?? 0) +
          (press[at + wide] ?? 0)
        press[at] = (around - slope(u, at, 1) - slope(v, at, wide)) / 4
      }
    }
    for (const at of this.inside) {
      u[at] = (u[at] ?? 0) - slope(press, at, 1)
      v[at] = (v[at] ?? 0) - slope(press, at, wide)
    }
  }

  private drift(seconds: number) {
    const { wide, high, u, v } = this
    this.u = new Float32Array(u.length)
    this.v = new Float32Array(v.length)
    const by = seconds * PACE
    for (let j = 0; j < high; j++) {
      for (let i = 0; i < wide; i++) {
        const at = j * wide + i
        const x = i - (u[at] ?? 0) * by
        const y = j - (v[at] ?? 0) * by
        this.u[at] = this.read(u, x, y)
        this.v[at] = this.read(v, x, y)
      }
    }
  }
}

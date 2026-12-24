import { clamp, mix, type Point } from '@/components/effects/koi/shared/numbers'

/** So many cells of air lie over the window, whatever its shape. */
const CELLS = 760
/** Cells the air crosses in a second at full wind. */
const PACE = 11
/** Rounds that keep the air from piling up anywhere. */
const ROUNDS = 10
/** How soon the air takes up the wind from outside, per second. */
const FEEDS = 1.1
/** How firmly a body in the way carries the air along, per second. */
const HOLDS = 16
/** Small swirls die in a grid this coarse. This keeps them turning. */
const SWIRL = 7
const FASTEST = 2.6

/** Change from cell to cell, along a row or, by a row's width, down. */
const slope = (field: Float32Array, at: number, stride: number) =>
  ((field[at + stride] ?? 0) - (field[at - stride] ?? 0)) / 2

/** Where the air is: the window, on the page. */
export interface WindowArea {
  width: number
  height: number
  top: number
}

/** A part of a body that stands in the wind. */
interface Bulk extends Point {
  /** 0 empty air, 1 solid. */
  solid: number
}

/**
 * Air over the window: a small grid that wind blows through. It cannot be
 * pressed together, so it has to go around a body, and it swirls behind it.
 * Speeds are in shares of a full wind.
 */
export class WindField {
  private wide = 0
  private high = 0
  private cell = 1
  private sky: WindowArea = { width: 1, height: 1, top: 0 }
  private u = new Float32Array(0)
  private v = new Float32Array(0)
  private nextU = new Float32Array(0)
  private nextV = new Float32Array(0)
  private press = new Float32Array(0)
  private spin = new Float32Array(0)
  private last: Point[] = []
  time = 0

  /** Pixels across one cell. */
  get grain() {
    return this.cell
  }

  /** Follows the window. A window of another shape starts with fresh air. */
  over(sky: WindowArea) {
    const isSame =
      this.sky.width === sky.width && this.sky.height === sky.height
    this.sky = sky
    if (isSame && this.wide > 0) return
    this.cell = Math.sqrt((sky.width * sky.height) / CELLS)
    this.wide = Math.ceil(sky.width / this.cell) + 2
    this.high = Math.ceil(sky.height / this.cell) + 2
    const size = this.wide * this.high
    const { x, y } = this.wind(0.5)
    this.u = new Float32Array(size).fill(x)
    this.v = new Float32Array(size).fill(y)
    this.nextU = new Float32Array(size)
    this.nextV = new Float32Array(size)
    this.press = new Float32Array(size)
    this.spin = new Float32Array(size)
    this.last = []
  }

  /**
   * The wind from outside at a height of the window. It comes from the left,
   * in gusts that are never quite the same.
   */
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

  /** Reads the air at a place on the page. */
  at(x: number, y: number): Point {
    const { cell, sky } = this
    const gx = x / cell + 0.5
    const gy = (y - sky.top) / cell + 0.5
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

  /** Visits every cell that is so many cells away from the edge. */
  private eachInside(margin: number, visit: (at: number) => void) {
    const { wide, high } = this
    for (let j = margin; j < high - margin; j++) {
      for (let i = margin; i < wide - margin; i++) visit(j * wide + i)
    }
  }

  /** The air in a cell takes up a share of another speed. */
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

  /** Gives swirls back what the coarse grid takes from them. */
  private turn(seconds: number) {
    const { wide, u, v, spin } = this
    this.eachInside(1, (at) => {
      spin[at] = slope(v, at, 1) - slope(u, at, wide)
    })
    const strength = (at: number) => Math.abs(spin[at] ?? 0)
    this.eachInside(2, (at) => {
      const dx = strength(at + 1) - strength(at - 1)
      const dy = strength(at + wide) - strength(at - wide)
      const size = Math.hypot(dx, dy) + 1e-4
      const push = ((spin[at] ?? 0) * SWIRL * seconds) / size
      u[at] = clamp((u[at] ?? 0) + dy * push, -FASTEST, FASTEST)
      v[at] = clamp((v[at] ?? 0) - dx * push, -FASTEST, FASTEST)
    })
  }

  /** Where a body is, the air moves as it does. */
  private block(seconds: number, bodies: readonly Bulk[]) {
    const { wide, high, cell, sky } = this
    const last = this.last.length === bodies.length ? this.last : []
    const share = 1 - Math.exp(-seconds * HOLDS)
    const speedOf = (now: number, before: number) =>
      clamp((now - before) / (seconds * cell * PACE), -2, 2)
    this.last = bodies.map(({ x, y, solid }, k) => {
      const here = { x, y: y - sky.top }
      const before = last[k] ?? here
      const i = Math.round(here.x / cell + 0.5)
      const j = Math.round(here.y / cell + 0.5)
      const isInside = i >= 1 && j >= 1 && i <= wide - 2 && j <= high - 2
      const speed = {
        x: speedOf(here.x, before.x),
        y: speedOf(here.y, before.y),
      }
      if (isInside) this.take(j * wide + i, speed, share * solid)
      return here
    })
  }

  /** What flows into a cell has to flow out of it. */
  private even() {
    const { wide, u, v, press } = this
    press.fill(0)
    for (let round = 0; round < ROUNDS; round++) {
      this.eachInside(1, (at) => {
        const around =
          (press[at - 1] ?? 0) +
          (press[at + 1] ?? 0) +
          (press[at - wide] ?? 0) +
          (press[at + wide] ?? 0)
        press[at] = (around - slope(u, at, 1) - slope(v, at, wide)) / 4
      })
    }
    this.eachInside(1, (at) => {
      u[at] = (u[at] ?? 0) - slope(press, at, 1)
      v[at] = (v[at] ?? 0) - slope(press, at, wide)
    })
  }

  /** The air carries its own motion along. */
  private drift(seconds: number) {
    const { wide, high, u, v, nextU, nextV } = this
    const by = seconds * PACE
    for (let j = 0; j < high; j++) {
      for (let i = 0; i < wide; i++) {
        const at = j * wide + i
        const x = i - (u[at] ?? 0) * by
        const y = j - (v[at] ?? 0) * by
        nextU[at] = this.read(u, x, y)
        nextV[at] = this.read(v, x, y)
      }
    }
    ;[this.u, this.nextU] = [nextU, u]
    ;[this.v, this.nextV] = [nextV, v]
  }
}

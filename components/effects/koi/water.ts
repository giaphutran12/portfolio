import { SCREEN } from './brush'
import { BREAKS, TONGUES, type Tongue } from './gorge'
import {
  dropSurface,
  type Mesh,
  makeStrip,
  makeSurface,
  Shader,
  Sheet,
  type Surface,
  sendCopies,
} from './graphics'
import { chance, clamp, mix, rise } from './numbers'
import { type Dice, makeDice } from './random'
import type { Fall, River } from './river'
import type { Swimmer } from './swimmer'
import * as shaders from './water-shaders'

interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  bright: number
}

interface Streak {
  x: number
  y: number
  way: number
  reach: number
  age: number
}

interface Puff {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
  thick: number
  bright: number
  seed: number
}

export interface WaterView {
  size: readonly [number, number]
  top: number
}

const MOST_DROPS = 420
const MOST_PUFFS = 40
const RIVER_STRANDS = 96
const MOST_STONES = 8
const DROP_WEIGHT = 900
const MOST_STREAKS = 26
const STREAK_SECONDS = 0.42
const BED_SAMPLES = 32
const PULL = 640
const FIRST = 150
/** Tells the strand shader which kind a strand is. */
const IN_RIVER = 10
const IN_TONGUE = 20

/** The painted water of the page: river, fall, cliffs, spray and mist. */
export class Water {
  private gl: WebGL2RenderingContext
  brush: Surface
  private river: River
  shader: Record<'curtain' | 'strand' | 'mark' | 'copy' | 'foam', Shader>
  private mesh: Record<'curtain' | 'strand' | 'river' | 'mark', Mesh>
  private beds: Sheet
  private counts = { curtain: 0, strand: 0 }
  cliff: Surface | null = null
  private billows: number[][] = []
  private cliffPlace = { top: 0, height: 1 }
  private dice: Dice = makeDice(5)
  private drops: Drop[] = []
  streaks: Streak[] = []
  private puffs: Puff[] = []
  run = 0
  clock = 0
  private owedMist = 0
  /** Fewer strokes on slow machines. */
  detail = 1
  /** Broken water where something large comes out, if anything does. */
  crown: { x: number; y: number; size: number; age: number } | null = null

  constructor(gl: WebGL2RenderingContext, brush: Surface, river: River) {
    this.gl = gl
    this.brush = brush
    this.river = river
    this.shader = {
      curtain: new Shader(gl, shaders.CURTAIN_VERTEX, shaders.CURTAIN_FRAGMENT),
      strand: new Shader(gl, shaders.STRAND_VERTEX, shaders.STRAND_FRAGMENT),
      mark: new Shader(gl, shaders.MARK_VERTEX, shaders.MARK_FRAGMENT),
      copy: new Shader(gl, SCREEN, shaders.COPY),
      foam: new Shader(gl, shaders.MARK_VERTEX, shaders.FOAM_FRAGMENT),
    }
    this.mesh = {
      curtain: makeStrip(gl, 48),
      strand: makeStrip(gl, 12),
      river: makeStrip(gl, 18),
      mark: makeStrip(gl, 1),
    }
    this.beds = new Sheet(gl, BED_SAMPLES, TONGUES.length)
    this.fillRiver()
  }

  /** Call when the river was laid again. */
  lay() {
    const { fall } = this.river.bed
    this.drops = []
    this.puffs = []
    this.counts = { curtain: 0, strand: 0 }
    this.billows = []
    if (!fall) return
    this.paintCliff(fall)
    for (const [row, tongue] of TONGUES.entries()) {
      this.beds.data.set(bedOf(tongue, fall), row * BED_SAMPLES * 4)
    }
    this.beds.hold()
    this.beds.send(TONGUES.length, 1)
    this.fillFall(fall)
  }

  /** The rock does not move, so it is painted once and kept. */
  private paintCliff(fall: Fall) {
    const { gl, brush } = this
    const { width } = this.river.bed
    const deep = fall.bottom - fall.top
    const top = fall.top - deep * 0.16
    const height = deep * 1.3
    const ratio = Math.min(1.25, window.devicePixelRatio)
    if (this.cliff) dropSurface(gl, this.cliff)
    this.cliff = makeSurface(
      gl,
      Math.round(width * ratio),
      Math.round(height * ratio),
      'bytes'
    )
    this.cliffPlace = { top, height }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.cliff.frame)
    gl.viewport(0, 0, this.cliff.width, this.cliff.height)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(null)
    const shader = new Shader(gl, SCREEN, shaders.CLIFF)
    shader.use({
      size: [width, height],
      top,
      brush,
      fall: [fall.left, fall.top, fall.right, fall.bottom],
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.deleteProgram(shader.program)
  }

  private fillRiver() {
    const list: number[] = []
    for (let i = 0; i < RIVER_STRANDS; i++) {
      const wild = chance(i * 1.31)
      const inward = chance(i * 3.9) ** 1.7 * 0.5
      const thick = chance(i * 6.1) ** 3
      list.push(
        chance(i * 2.7) < 0.5 ? inward : 1 - inward,
        chance(i * 5.3),
        mix(0.45, 0.95, wild),
        chance(i * 7.9),
        IN_RIVER,
        mix(170, 460, wild),
        mix(1, 10, thick),
        mix(0.9, 0.7, thick)
      )
    }
    sendCopies(this.gl, this.mesh.river, list)
  }

  /** A few huge strokes, then the strands and the spray that leave them. */
  private fillFall(fall: Fall) {
    const wide = fall.right - fall.left
    const deep = fall.bottom - fall.top
    const scale = clamp(wide / 760, 0.4, 1.25)
    const curtains: number[] = []
    for (const [row, { near, load, path }] of TONGUES.entries()) {
      const half = Math.max(...path.map(([, , size]) => size)) * wide
      const bright = mix(0.42, 1, rise(0, 0.8, near))
      const add = (
        lane: number,
        share: number,
        wet: number,
        light: number,
        key: number
      ) =>
        curtains.push(
          row,
          lane,
          share,
          chance(row * 3.1 + key),
          wet,
          light,
          half,
          near
        )
      add(0, 1, load, bright, 0.7)
      if (near < 0.4) continue
      add(-0.72, 0.36, load - 0.16, bright, 1.9)
      add(0.76, 0.34, load - 0.2, bright, 3.3)
    }
    this.counts.curtain = curtains.length / 8
    sendCopies(this.gl, this.mesh.curtain, curtains)

    const strands: number[] = []
    for (const [row, { near, path }] of TONGUES.entries()) {
      const half = (path.at(-1)?.[2] ?? 0.05) * wide
      const count = Math.round(mix(5, 17, near) * clamp(half / 60, 0.5, 1.6))
      for (let i = 0; i < count; i++) {
        const key = row * 31 + i
        strands.push(
          row,
          chance(key * 4.7),
          0,
          chance(key * 7.3),
          IN_TONGUE * mix(0.5, 0.62, near),
          mix(0.05, 0.24, chance(key * 8.7)),
          mix(0.7, 5.5, chance(key * 9.1) ** 2) * mix(0.6, 1, near) * scale,
          mix(0.4, 1, near)
        )
      }
    }
    for (const [b, { u, v, wide: spread, strong, near }] of BREAKS.entries()) {
      const x = fall.left + u * wide
      const y = fall.top + v * deep
      const billows = Math.max(1, Math.round((spread * wide) / (34 * scale)))
      for (let i = 0; i < billows; i++) {
        const key = b * 53 + i
        const side = billows > 1 ? (i / (billows - 1)) * 2 - 1 : 0
        const size =
          mix(24, 54, chance(key * 2.1)) *
          Math.sqrt(strong) *
          scale *
          mix(1.1, 0.62, Math.abs(side))
        this.billows.push([
          x + side * spread * wide * 1.05,
          y - size * mix(0.05, 0.5, chance(key * 3.7)),
          (chance(key * 4.9) - 0.5) * 0.3,
          size * mix(1.5, 2.2, chance(key)),
          size * mix(0.62, 0.95, chance(key * 6.1)),
          Math.round(mix(0.6, 1, near) * 100) + chance(key * 7.9) * 0.99,
          1,
          0,
        ])
      }
      const count = Math.round(96 * strong * mix(0.5, 1, scale))
      for (let i = 0; i < count; i++) {
        const key = b * 131 + i
        const side = chance(key * 1.7) * 2 - 1
        const isFlung = i % 23 === 7 && strong > 0.6
        const way =
          -Math.PI / 2 + side * mix(0.2, 1.25, chance(key * 2.9) ** 0.8)
        strands.push(
          x + side * spread * chance(key * 3.3) * wide,
          y + 8 - 40 * strong * scale * chance(key * 7.7) ** 2,
          mix(0.55, 1, near) * mix(0.85, 1, chance(key * 4.1)),
          chance(key * 5.9),
          way,
          (isFlung
            ? mix(300, 460, chance(key * 6.7))
            : mix(120, 430, chance(key * 6.7) ** 1.4)) *
            mix(0.62, 1, clamp(strong)) *
            mix(0.6, 1, scale),
          (isFlung
            ? mix(4.6, 9, chance(key * 8.3))
            : mix(0.9, 3.4, chance(key * 8.3) ** 2.2)) * scale,
          mix(0.45, 0.95, chance(key * 9.7))
        )
      }
    }
    this.counts.strand = strands.length / 8
    sendCopies(this.gl, this.mesh.strand, strands)
  }

  /** Water thrown up from a spot, as flung ink. */
  splash(
    x: number,
    y: number,
    {
      count,
      force,
      wide = Math.PI,
      up = -Math.PI / 2,
      bright = 0.9,
      size = 1,
    }: {
      count: number
      force: number
      wide?: number
      up?: number
      bright?: number
      size?: number
    }
  ) {
    const { dice, drops } = this
    const whole = Math.floor(count * this.detail + dice())
    for (let i = 0; i < whole; i++) {
      if (drops.length >= MOST_DROPS) drops.shift()
      const way = up + (dice() - 0.5) * wide
      const speed = force * (0.25 + 0.95 * dice() ** 1.4)
      drops.push({
        x: x + (dice() - 0.5) * 14,
        y: y + (dice() - 0.5) * 8,
        vx: Math.cos(way) * speed,
        vy: Math.sin(way) * speed,
        age: 0,
        life: 0.45 + 0.8 * dice(),
        size: (0.8 + 4.2 * dice() ** 3) * size,
        bright: bright * (0.75 + 0.25 * dice()),
      })
    }
  }

  /** Wind: one thin dry stroke that is gone in a moment. */
  streak(x: number, y: number, way: number, reach: number) {
    if (this.streaks.length < MOST_STREAKS) {
      this.streaks.push({ x, y, way, reach, age: 0 })
    }
  }

  puff(x: number, y: number, plan: Partial<Puff> = {}) {
    if (this.puffs.length >= MOST_PUFFS) this.puffs.shift()
    this.puffs.push({
      x,
      y,
      vx: 0,
      vy: -20,
      age: 0,
      life: 4,
      size: 150,
      thick: 0.2,
      bright: 0.8,
      seed: this.dice(),
      ...plan,
    })
  }

  private sees({ top, bottom }: Fall, view: WaterView) {
    return view.top < bottom + 160 && view.top + view.size[1] > top - 160
  }

  step(seconds: number, view: WaterView, swimmers: readonly Swimmer[]) {
    const { river, dice } = this
    const { fall } = river.bed
    const middle = view.top + view.size[1] / 2
    const lip = fall?.top ?? Number.POSITIVE_INFINITY
    this.clock += seconds
    this.run += river.speedAt(Math.min(middle, lip - 1)) * seconds
    for (const drop of this.drops) {
      drop.age += seconds
      drop.vy += DROP_WEIGHT * seconds
      drop.x += drop.vx * seconds
      drop.y += drop.vy * seconds
    }
    this.drops = this.drops.filter(({ age, life }) => age < life)
    for (const puff of this.puffs) {
      puff.age += seconds
      puff.x += puff.vx * seconds
      puff.y += puff.vy * seconds
      puff.vx *= Math.exp(-seconds * 0.5)
      puff.vy = mix(puff.vy, -12, seconds * 0.6)
    }
    this.puffs = this.puffs.filter(({ age, life }) => age < life)
    for (const streak of this.streaks) streak.age += seconds
    this.streaks = this.streaks.filter(({ age }) => age < STREAK_SECONDS)
    if (!(fall && this.sees(fall, view))) return

    this.owedMist += seconds * 2.6
    while (this.owedMist > 1) {
      this.owedMist -= 1
      const wide = fall.right - fall.left
      this.puff(fall.left + wide * mix(0.2, 0.86, dice()), fall.bottom + 26, {
        vx: (dice() - 0.5) * 70,
        vy: -24 - 26 * dice(),
        life: 4 + 2.4 * dice(),
        size: mix(90, 210, dice()),
        thick: mix(0.05, 0.11, dice()),
        bright: 0.8,
      })
    }
    for (const swimmer of swimmers) this.tearOff(swimmer, seconds)
  }

  /** A fish fighting the fall throws spray back from its head and flanks. */
  private tearOff(swimmer: Swimmer, seconds: number) {
    const { river, dice } = this
    if (!river.isInFall(swimmer.nose.y)) return
    const { heading, length, body } = swimmer
    const against = Math.hypot(body.through.x, body.through.y) / 700
    if (dice() > seconds * 95 * against) return
    const side = dice() < 0.5 ? -1 : 1
    const spot = body.at(length * mix(0.02, 0.42, dice() ** 1.5))
    this.splash(
      spot.x - Math.sin(heading) * side * length * 0.1,
      spot.y + Math.cos(heading) * side * length * 0.1,
      {
        count: 1.7,
        force: 170 + 330 * against,
        wide: 0.7,
        up: heading + side * mix(1.2, 2.3, dice()),
        size: 0.85,
      }
    )
  }

  draw(view: WaterView, swimmers: readonly Swimmer[], strength: number) {
    const { gl, brush, river, clock, run, beds, shader, mesh } = this
    const { fall, width } = river.bed
    const box = { size: view.size, top: view.top, brush }
    const middle = view.top + view.size[1] / 2
    const reach = view.size[1]
    const stones = new Float32Array(MOST_STONES * 4)
    const near = river.rocks.filter(({ y }) => Math.abs(y - middle) < reach)
    for (const [i, { x, y, size }] of near.slice(0, MOST_STONES).entries()) {
      stones.set([x, y, size, x < width / 2 ? 1 : -1], i * 4)
    }
    const mouthY = fall ? fall.top : 0
    const values = {
      ...box,
      clock,
      run,
      strength,
      tongues: beds,
      fall: fall
        ? [fall.left, fall.top, fall.right, fall.bottom]
        : [0, 1e9, width, 1e9 + 1],
      mouth: fall
        ? [river.climbX(mouthY - 20), (fall.right - fall.left) * 0.07, 0]
        : [width / 2, 100, 0],
      stones,
      swimmers: roomFor(swimmers),
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (strength > 0.01) {
      shader.strand.use(values)
      this.drawStrip(mesh.river, RIVER_STRANDS * this.detail)
    }
    if (fall && this.cliff && this.sees(fall, view)) {
      gl.bindVertexArray(null)
      shader.copy.use({
        ...box,
        picture: this.cliff,
        place: [0, this.cliffPlace.top],
        box: [width, this.cliffPlace.height],
      })
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    if (fall && this.sees(fall, view)) {
      shader.curtain.use(values)
      this.drawStrip(mesh.curtain, this.counts.curtain)
      shader.strand.use(values)
      this.drawStrip(mesh.strand, this.counts.strand * mix(0.5, 1, this.detail))
      shader.foam.use({ ...box, clock })
      this.sendMarks(this.billows)
    }
    shader.foam.use({ ...box, clock })
    this.sendMarks(this.crownMarks())

    shader.mark.use({ ...box, isMist: 0 })
    this.sendMarks(this.drops.map(markDrop))
    this.sendMarks(this.streaks.map(markStreak))
    shader.mark.use({ isMist: 1 })
    this.sendMarks(this.puffs.map(markPuff))
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  /** Where the dragon pours out, the water stands up round it. */
  private crownMarks(): number[][] {
    const { crown } = this
    if (!crown) return []
    const { x, y, size, age } = crown
    const grown = rise(0, 0.25, age) * size
    return [-0.9, -0.3, 0.35, 0.95].map((side, i) => [
      x + side * size * 0.72,
      y + 10 + Math.abs(side) * 8,
      side * 0.25,
      grown * 1.5,
      grown * (1.15 - Math.abs(side) * 0.4),
      96 + i * 0.23,
      1,
      0,
    ])
  }

  private sendMarks(marks: readonly (readonly number[])[]) {
    if (marks.length === 0) return
    sendCopies(this.gl, this.mesh.mark, marks.flat())
    this.drawStrip(this.mesh.mark, marks.length)
  }

  private drawStrip({ array, corners }: Mesh, copies: number) {
    const { gl } = this
    gl.bindVertexArray(array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, corners, Math.floor(copies))
  }
}

/** Discs along each fish that the water has to go round. */
function roomFor(swimmers: readonly Swimmer[]): Float32Array {
  const room = new Float32Array(shaders.MOST_FISH * 3)
  let at = 0
  for (const { body, length } of swimmers) {
    const spots = length > 100 ? [0.08, 0.2, 0.33, 0.47, 0.62] : [0.12, 0.42]
    for (const share of spots) {
      if (at >= room.length) return room
      const { x, y } = body.at(length * share)
      room.set([x, y, length * mix(0.115, 0.05, rise(0.25, 0.75, share))], at)
      at += 3
    }
  }
  return room
}

/** Samples a tongue evenly in falling time, so fast water is stretched. */
function bedOf({ path, near }: Tongue, fall: Fall): number[] {
  const wide = fall.right - fall.left
  const deep = fall.bottom - fall.top
  const first = path[0]
  const last = path.at(-1)
  if (!(first && last)) return []
  const drop = (last[0] - first[0]) * deep
  const begin = FIRST * mix(0.6, 1, near)
  const seconds = (Math.sqrt(begin * begin + 2 * PULL * drop) - begin) / PULL
  const row: number[] = []
  for (let i = 0; i < BED_SAMPLES; i++) {
    const time = (i / (BED_SAMPLES - 1)) * seconds
    const fallen = begin * time + 0.5 * PULL * time * time
    const v = first[0] + fallen / deep
    const [u, half] = bendAt(path, v)
    row.push(fall.left + u * wide, fall.top + v * deep, half * wide, seconds)
  }
  return row
}

/** Where a tongue runs at a height, as one smooth curve through its bends. */
function bendAt(path: Tongue['path'], v: number): readonly [number, number] {
  let i = 0
  while (i < path.length - 2 && (path[i + 1]?.[0] ?? 0) < v) i++
  const b = path[i]
  const c = path[i + 1]
  if (!(b && c)) return [0.5, 0.05]
  const a = path[i - 1] ?? b
  const d = path[i + 2] ?? c
  const span = c[0] - b[0] || 1
  const t = clamp((v - b[0]) / span)
  const smooth = (axis: 1 | 2) => {
    const from = ((c[axis] - a[axis]) / (c[0] - a[0] || 1)) * span
    const to = ((d[axis] - b[axis]) / (d[0] - b[0] || 1)) * span
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * b[axis] +
      (t3 - 2 * t2 + t) * from +
      (3 * t2 - 2 * t3) * c[axis] +
      (t3 - t2) * to
    )
  }
  return [smooth(1), Math.max(0.004, smooth(2))]
}

const markDrop = (drop: Drop): number[] => {
  const speed = Math.hypot(drop.vx, drop.vy)
  return [
    drop.x,
    drop.y,
    Math.atan2(drop.vy, drop.vx),
    drop.size * 1.7 + speed * (drop.size > 5 ? 0.05 : 0.016),
    drop.size,
    Math.round(drop.bright * 100) + chance(drop.size) * 0.99,
    Math.min(1, (1 - drop.age / drop.life) * 2.4),
    0,
  ]
}

const markStreak = ({ x, y, way, reach, age }: Streak): number[] => {
  const share = age / STREAK_SECONDS
  return [
    x,
    y,
    way,
    reach * mix(0.5, 1, rise(0, 0.4, share)),
    1.5,
    62 + chance(reach) * 0.99,
    rise(1, 0.35, share) * 0.8,
    0,
  ]
}

const markPuff = (puff: Puff): number[] => {
  const share = puff.age / puff.life
  const size = puff.size * mix(0.55, 1.5, share ** 0.6)
  return [
    puff.x,
    puff.y,
    0,
    size,
    size * 0.62,
    Math.round(puff.bright * 100) + puff.seed * 0.99,
    puff.thick * rise(0, 0.3, share) * rise(1, 0.4, share),
    0,
  ]
}

import {
  type Mesh,
  makeStrip,
  Shader,
  type Surface,
  sendCopies,
} from '@/components/effects/koi/drawing/graphics'
import type { Shot } from '@/components/effects/koi/shared/camera-shot'

import { chance, mix } from '@/components/effects/koi/shared/numbers'
import { type Dice, makeDice } from '@/components/effects/koi/shared/random'
import type { River } from './river'
import * as shaders from './water-shaders'

interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
}

interface Streak {
  x: number
  y: number
  way: number
  reach: number
  age: number
}

export interface WaterView {
  size: readonly [number, number]
  top: number
}

/** The fall as the camera sees it. */
export interface FallView {
  shot: Shot
  /** Page spot in the middle of the window. */
  origin: readonly [number, number]
  /** Above this height of the page the strokes have not begun yet. */
  roof: number
  /** 0 all of it is there, 1 it is gone. */
  dry: number
}

const MOST_DROPS = 300
const MOST_STREAKS = 26
const RIVER_STRANDS = 96
const DROP_WEIGHT = 900
const STREAK_SECONDS = 0.42
/** Where the water lands, on the sheet the rail is drawn on. */
export const LANDS = 1996

/** The strokes of the fall: place from its middle, half width, top, load, speed. */
// biome-ignore format: a table reads best in rows
const STROKES: readonly (readonly [number, number, number, number, number])[] = [
  [-58, 12, 420, 0.40, 1.0], [56, 10, 380, 0.36, 0.92],
  [-71, 6, 520, 0.14, 1.15], [-42, 4, 610, 0.02, 1.2],
  [40, 4, 560, 0.0, 1.25], [69, 6, 480, 0.16, 1.05],
  [81, 3.4, 660, -0.06, 1.3], [-85, 3.4, 700, -0.08, 1.3],
  [-30, 2.2, 740, -0.18, 1.4], [28, 2, 700, -0.2, 1.45],
  [8, 1.4, 820, -0.26, 1.5], [93, 2.2, 860, -0.18, 1.35],
  [-98, 2.2, 900, -0.2, 1.35], [-12, 1.4, 780, -0.28, 1.5],
]

/** The painted water of the page: river, fall and spray. */
export class Water {
  private gl: WebGL2RenderingContext
  brush: Surface
  private river: River
  readonly shader: Record<
    'strand' | 'stroke' | 'spray' | 'foam' | 'mark',
    Shader
  >
  private mesh: Record<'river' | 'stroke' | 'spray' | 'foam' | 'mark', Mesh>
  private counts = { spray: 0, foam: 0 }
  readonly dice: Dice = makeDice(5)
  private drops: Drop[] = []
  private streaks: Streak[] = []
  /** How far the water of the river has run. */
  run = 0
  clock = 0
  /** Fewer strokes on slow machines. */
  detail = 1

  constructor(gl: WebGL2RenderingContext, brush: Surface, river: River) {
    this.gl = gl
    this.brush = brush
    this.river = river
    this.shader = {
      strand: new Shader(gl, shaders.STRAND_VERTEX, shaders.STRAND_FRAGMENT),
      stroke: new Shader(gl, shaders.STROKE_VERTEX, shaders.STROKE_FRAGMENT),
      spray: new Shader(gl, shaders.SPRAY_VERTEX, shaders.SPRAY_FRAGMENT),
      foam: new Shader(gl, shaders.FOAM_VERTEX, shaders.FOAM_FRAGMENT),
      mark: new Shader(gl, shaders.MARK_VERTEX, shaders.MARK_FRAGMENT),
    }
    this.mesh = {
      river: makeStrip(gl, 18),
      stroke: makeStrip(gl, 1),
      spray: makeStrip(gl, 12),
      foam: makeStrip(gl, 1),
      mark: makeStrip(gl, 1),
    }
    this.fillRiver()
    this.fillFall()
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
        1,
        chance(i * 7.9),
        0,
        mix(170, 460, wild),
        mix(1, 10, thick),
        mix(0.9, 0.7, thick)
      )
    }
    sendCopies(this.gl, this.mesh.river, list)
  }

  private fillFall() {
    const { gl, mesh } = this
    sendCopies(
      gl,
      mesh.stroke,
      STROKES.flatMap(([x, half, top, load, speed], i) => [
        x,
        half,
        top,
        LANDS + 6,
        chance(i * 3.7 + 1),
        speed,
        load,
        0,
      ])
    )
    const spray: number[] = []
    for (let i = 0; i < 300; i++) {
      const isDrop = i % 3 === 0
      const side = chance(i * 1.7) * 2 - 1
      const wild = chance(i * 2.9)
      const low = chance(i * 4.1) ** 0.6
      spray.push(
        1390 + side * mix(10, 86, chance(i * 3.3)),
        LANDS + 6 - 8 * chance(i * 7.7),
        isDrop ? mix(0.35, 0.95, wild) : mix(0.7, 2.7, wild ** 1.8),
        chance(i * 5.9),
        -Math.PI / 2 + side * mix(0.3, 1.5, low),
        isDrop ? mix(80, 165, wild) : mix(46, 128, wild) * mix(0.8, 1.25, low),
        mix(0.7, 1.2, chance(i * 6.7)),
        isDrop ? 0.03 : mix(0.2, 0.44, chance(i * 8.3))
      )
    }
    this.counts.spray = spray.length / 8
    sendCopies(gl, mesh.spray, spray)
    const foam: number[] = []
    for (let i = 0; i < 13; i++) {
      const side = (i / 12) * 2 - 1
      const far = Math.abs(side)
      foam.push(
        1390 + side * 108,
        LANDS + 5 - 7 * (1 - far),
        mix(38, 30, far),
        mix(25, 9, far),
        chance(i * 5.1),
        0,
        0,
        0
      )
    }
    this.counts.foam = foam.length / 8
    sendCopies(gl, mesh.foam, foam)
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
      size = 1,
    }: {
      count: number
      force: number
      wide?: number
      up?: number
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
      })
    }
  }

  /** Wind: one thin dry stroke that is gone in a moment. */
  streak(x: number, y: number, way: number, reach: number) {
    if (this.streaks.length < MOST_STREAKS) {
      this.streaks.push({ x, y, way, reach, age: 0 })
    }
  }

  /** One tick. `carried` is how far the water moved with the reader. */
  step(seconds: number, view: WaterView, carried: number) {
    this.clock += seconds
    this.run +=
      this.river.speedAt(view.top + view.size[1] / 2) * seconds + carried
    for (const drop of this.drops) {
      drop.age += seconds
      drop.vy += DROP_WEIGHT * seconds
      drop.x += drop.vx * seconds
      drop.y += drop.vy * seconds
    }
    this.drops = this.drops.filter(({ age, life }) => age < life)
    for (const streak of this.streaks) streak.age += seconds
    this.streaks = this.streaks.filter(({ age }) => age < STREAK_SECONDS)
  }

  draw(view: WaterView, strength: number, fall: FallView | null) {
    const { gl, brush, river, clock, run, shader, mesh, detail } = this
    const box = { size: view.size, top: view.top, brush, clock }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (strength > 0.01) {
      shader.strand.use({
        ...box,
        run,
        strength,
        mouth: river.mouth,
      })
      this.drawStrip(mesh.river, RIVER_STRANDS * detail)
    }
    if (fall && fall.dry < 1) {
      const { shot, origin, dry, roof } = fall
      const seen = {
        ...box,
        shot: [shot.x, shot.y, shot.zoom],
        origin,
        dry,
        roof,
      }
      shader.stroke.use(seen)
      this.drawStrip(mesh.stroke, STROKES.length)
      shader.foam.use(seen)
      this.drawStrip(mesh.foam, this.counts.foam)
      shader.spray.use(seen)
      this.drawStrip(mesh.spray, this.counts.spray * mix(0.5, 1, detail))
    }
    shader.mark.use(box)
    this.sendMarks(this.drops.map(markDrop))
    this.sendMarks(this.streaks.map(markStreak))
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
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

const markDrop = ({ x, y, vx, vy, age, life, size }: Drop) => {
  const speed = Math.hypot(vx, vy)
  const left = 1 - age / life
  return [
    x,
    y,
    Math.atan2(vy, vx),
    size * (1.2 + speed / 170),
    size * (0.55 + 0.45 * left),
    100 + size,
    Math.min(1, left * 2.4),
    0,
  ]
}

const markStreak = ({ x, y, way, reach, age }: Streak) => {
  const share = age / STREAK_SECONDS
  return [
    x - Math.cos(way) * reach * share,
    y - Math.sin(way) * reach * share,
    way + Math.PI,
    reach * (0.5 + 0.5 * share),
    1.5,
    100 + (x % 1),
    Math.sin(share * Math.PI) * 0.7,
    0,
  ]
}

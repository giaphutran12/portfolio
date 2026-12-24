import {
  type Mesh,
  makeStrip,
  Shader,
  type Surface,
  sendCopies,
} from '@/components/effects/koi/drawing/graphics'
import type { Shot } from '@/components/effects/koi/shared/camera-shot'
import { mix } from '@/components/effects/koi/shared/numbers'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'

import { FlungWater } from './flung-water'
import {
  type CopyRow,
  drawCopies,
  type Size,
  startBlending,
  stopBlending,
} from './passes'
import type { River } from './river'
import {
  fallStrokes,
  foamStrokes,
  riverStrands,
  sprayStrokes,
} from './stroke-tables'
import * as shaders from './water-shaders'

export interface WaterView {
  size: Size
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

/** One kind of stroke: how it is painted, and where each of them stands. */
class Strokes {
  private readonly gl: WebGL2RenderingContext
  private readonly shader: Shader
  private readonly mesh: Mesh
  private count = 0

  constructor(
    gl: WebGL2RenderingContext,
    [vertex, fragment]: readonly [vertex: string, fragment: string],
    { steps, rows = [] }: { steps: number; rows?: readonly CopyRow[] }
  ) {
    this.gl = gl
    this.shader = new Shader(gl, vertex, fragment)
    this.mesh = makeStrip(gl, steps)
    this.place(rows)
  }

  place(rows: readonly CopyRow[]) {
    this.count = rows.length
    if (this.count > 0) sendCopies(this.gl, this.mesh, rows.flat())
  }

  draw(values: Parameters<Shader['use']>[0], share = 1) {
    if (this.count === 0) return
    drawCopies(this.gl, this.mesh, this.count * share, this.shader, values)
  }
}

/** The painted water of the page: river, fall and spray. */
export class Water {
  /** Fewer strokes on slow machines. */
  detail = 1
  clock = 0
  private readonly gl: WebGL2RenderingContext
  private readonly brush: Surface
  private readonly river: River
  private readonly flung = new FlungWater()
  private readonly strands: Strokes
  private readonly fall: Strokes
  private readonly foam: Strokes
  private readonly spray: Strokes
  private readonly marks: Strokes
  /** How far the water of the river has run. */
  private run = 0

  constructor(gl: WebGL2RenderingContext, brush: Surface, river: River) {
    this.gl = gl
    this.brush = brush
    this.river = river
    this.strands = new Strokes(gl, shaders.STRAND, {
      steps: 18,
      rows: riverStrands(),
    })
    this.fall = new Strokes(gl, shaders.FALL, { steps: 1, rows: fallStrokes() })
    this.foam = new Strokes(gl, shaders.FOAM, { steps: 1, rows: foamStrokes() })
    this.spray = new Strokes(gl, shaders.SPRAY, {
      steps: 12,
      rows: sprayStrokes(),
    })
    this.marks = new Strokes(gl, shaders.MARK, { steps: 1 })
  }

  splash: WaterEffects['splash'] = (x, y, plan) =>
    this.flung.splash(x, y, plan, this.detail)

  streak: WaterEffects['streak'] = (...where) => this.flung.streak(...where)

  /** One tick. `carried` is how far the water moved with the reader. */
  step(seconds: number, { size, top }: WaterView, carried: number) {
    this.clock += seconds
    this.run += this.river.speedAt(top + size[1] / 2) * seconds + carried
    this.flung.step(seconds)
  }

  draw({ size, top }: WaterView, strength: number, fall: FallView | null) {
    const { gl, brush, clock } = this
    const scene = { size, top, brush, clock }
    startBlending(gl, 'over')
    if (strength > 0.01) {
      const { mouth } = this.river
      const { run, detail } = this
      this.strands.draw({ ...scene, run, strength, mouth }, detail)
    }
    if (fall && fall.dry < 1) this.drawFall(scene, fall)
    for (const rows of this.flung.marks) {
      this.marks.place(rows)
      this.marks.draw(scene)
    }
    stopBlending(gl)
  }

  private drawFall(
    scene: WaterView & { brush: Surface; clock: number },
    { shot, origin, dry, roof }: FallView
  ) {
    const camera = { shot: [shot.x, shot.y, shot.zoom], origin }
    const values = { ...scene, ...camera, dry, roof }
    this.fall.draw(values)
    this.foam.draw(values)
    this.spray.draw(values, mix(0.5, 1, this.detail))
  }
}

import { SCREEN } from '@/components/effects/koi/drawing/brush'
import {
  type Mesh,
  makeStrip,
  makeSurface,
  Shader,
  type Surface,
} from '@/components/effects/koi/drawing/graphics'
import {
  advance,
  cellsOf,
  drawSpots,
  dropSurfaces,
  type Size,
  type SurfacePair,
} from './passes'
import * as shaders from './pond-shaders'

const WAVE_CELL = 7
const TRACE_CELL = 2.4

/** A push on the surface: where, how wide, how much outward. */
export type Push = readonly [x: number, y: number, reach: number, bow: number]
/** A drop of ink: where, how wide, how much. */
export type Drip = readonly [x: number, y: number, reach: number, ink: number]

interface Moment {
  top: number
  /** How far the page moved under the water since the last tick. */
  shift: number
  /** Pixels a second that loose ink runs down. */
  current: number
  clock: number
}

function makeSurfaces(gl: WebGL2RenderingContext, size: Size) {
  const waveCells = cellsOf(size, WAVE_CELL)
  const traceCells = cellsOf(size, TRACE_CELL)
  const waves: SurfacePair = [
    makeSurface(gl, ...waveCells, 'halves'),
    makeSurface(gl, ...waveCells, 'halves'),
  ]
  const traces: SurfacePair = [
    makeSurface(gl, ...traceCells, 'pair'),
    makeSurface(gl, ...traceCells, 'pair'),
  ]
  return { waves, traces, touches: makeSurface(gl, ...waveCells, 'halves') }
}

/** The skin of the water: the travelling wave, and loose ink that drifts on it. */
export class WaterSurface {
  private readonly gl: WebGL2RenderingContext
  private readonly brush: Surface
  private readonly spots: Mesh
  private readonly shader: Record<'splat' | 'wave' | 'trace', Shader>
  private size: Size = [1, 1]
  private surfaces: ReturnType<typeof makeSurfaces>

  constructor(gl: WebGL2RenderingContext, brush: Surface) {
    this.gl = gl
    this.brush = brush
    this.spots = makeStrip(gl, 1)
    this.shader = {
      splat: new Shader(gl, shaders.SPLAT_VERTEX, shaders.SPLAT_FRAGMENT),
      wave: new Shader(gl, SCREEN, shaders.WAVE),
      trace: new Shader(gl, SCREEN, shaders.TRACE),
    }
    this.surfaces = makeSurfaces(gl, this.size)
  }

  get waves(): Surface {
    return this.surfaces.waves[0]
  }

  get trace(): Surface {
    return this.surfaces.traces[0]
  }

  resize(size: Size) {
    this.drop()
    this.size = size
    this.surfaces = makeSurfaces(this.gl, size)
  }

  /** One tick: bodies and clicks push the water, and ink falls into it. */
  stir(pushes: readonly Push[], drips: readonly Drip[], moment: Moment) {
    const shift = moment.shift / this.size[1]
    this.pushWaves(pushes, moment.top, shift)
    this.spreadInk(drips, moment, shift)
  }

  private pushWaves(pushes: readonly Push[], top: number, shift: number) {
    const { touches, waves } = this.surfaces
    this.touch(
      pushes.map(([x, y, reach, bow]) => [x, y - top, reach, 0, 0, 0, bow, 0])
    )
    advance(this.gl, waves, this.shader.wave, { push: touches, shift })
  }

  private spreadInk(
    drips: readonly Drip[],
    { top, current, clock }: Moment,
    shift: number
  ) {
    const { touches, traces } = this.surfaces
    const least = WAVE_CELL * 0.8
    this.touch(
      drips.map(([x, y, reach, ink]) => [
        ...[x, y - top, Math.max(reach, least), 0],
        ...[0, 0, 0, ink],
      ])
    )
    advance(this.gl, traces, this.shader.trace, {
      waves: this.waves,
      drops: touches,
      brush: this.brush,
      size: this.size,
      shift,
      clock,
      fall: current / 60,
    })
  }

  private touch(rows: readonly (readonly number[])[]) {
    const { gl, size, spots: mesh, surfaces } = this
    const { splat: shader } = this.shader
    drawSpots(gl, surfaces.touches, 'added', { mesh, shader, size }, rows)
  }

  drop() {
    const { waves, traces, touches } = this.surfaces
    dropSurfaces(this.gl, [...waves, ...traces, touches])
  }
}

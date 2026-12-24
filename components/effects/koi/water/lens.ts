import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import { SCREEN } from '@/components/effects/koi/drawing/brush'
import {
  dropSurface,
  type Mesh,
  makeStrip,
  makeSurface,
  Shader,
  Sheet,
  type Surface,
  sendCopies,
} from '@/components/effects/koi/drawing/graphics'
import * as shaders from './lens-shaders'
import { ROWS, SPOTS, type Tubes, writeTubes } from './lens-tubes'

/** Bodies, then legs. */
const MOST_TUBES = 8
/** Page pixels to one cell of the soft map. */
const PULL_CELL = 4
/**
 * Shares of the way in one tick: back to rest behind a body, which takes about
 * 0.8 s, and toward a body that is here.
 */
const PACE = [0.075, 0.34] as const

/**
 * Bodies as solid lenses. Keeps two small maps of where the page is bent, for
 * the shaders that draw words, thin lines, films and photos.
 */
export class Lens {
  gl: WebGL2RenderingContext
  sheet: Sheet
  last = new Float32Array(SPOTS * MOST_TUBES * ROWS * 4)
  tubes: Tubes = { bodies: 0, all: 0 }
  strip: Mesh
  empty: WebGLVertexArrayObject
  shader: Record<'wrap' | 'pull' | 'close', Shader>
  private round: Surface | null = null
  private depth: WebGLRenderbuffer | null = null
  private aim: Surface | null = null
  soft: [Surface, Surface] | null = null
  size: readonly [number, number] = [1, 1]
  private isNew = true

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.sheet = new Sheet(gl, SPOTS, MOST_TUBES * ROWS)
    this.strip = makeStrip(gl, SPOTS - 1)
    this.empty = gl.createVertexArray()
    this.shader = {
      wrap: new Shader(gl, shaders.WRAP_VERTEX, shaders.WRAP_FRAGMENT),
      pull: new Shader(gl, shaders.PULL_VERTEX, shaders.PULL_FRAGMENT),
      close: new Shader(gl, SCREEN, shaders.CLOSE),
    }
  }

  resize(width: number, height: number) {
    const { gl } = this
    this.dropMaps()
    this.size = [width, height]
    this.round = makeSurface(gl, Math.ceil(width), Math.ceil(height), 'halves')
    this.depth = gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth)
    gl.renderbufferStorage(
      gl.RENDERBUFFER,
      gl.DEPTH_COMPONENT16,
      this.round.width,
      this.round.height
    )
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      this.depth
    )
    const cells = [
      Math.ceil(width / PULL_CELL),
      Math.ceil(height / PULL_CELL),
    ] as const
    this.aim = makeSurface(gl, ...cells, 'halves')
    this.soft = [
      makeSurface(gl, ...cells, 'pair'),
      makeSurface(gl, ...cells, 'pair'),
    ]
  }

  /** Takes note of where the bodies are, once a tick. */
  record(figures: readonly AnimalBody[], hasJumped: boolean) {
    const { sheet, last } = this
    last.set(sheet.data)
    sheet.turn()
    this.tubes = writeTubes(
      sheet,
      last,
      figures,
      MOST_TUBES,
      hasJumped || this.isNew
    )
    if (hasJumped || this.isNew) sheet.hold()
    this.isNew = false
  }

  /** One tick: the page gives way under the bodies and closes behind them. */
  close(top: number, shift: number) {
    const { gl, aim, soft, size, tubes } = this
    if (!(aim && soft)) return
    this.sheet.send(tubes.all * ROWS, 1)
    this.open(aim)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.FUNC_ADD)
    gl.blendFunc(gl.ONE, gl.ONE)
    this.lay('pull', tubes.all, top)
    gl.disable(gl.BLEND)

    const [before, after] = soft
    this.open(after)
    gl.bindVertexArray(this.empty)
    this.shader.close.use({
      before,
      aim,
      shift: shift / size[1],
      pace: PACE,
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    soft.reverse()
  }

  /** The round skins, as they are between the last two ticks. */
  draw(top: number, share: number) {
    const { gl, round, tubes } = this
    if (!round) return
    this.sheet.send(tubes.all * ROWS, share)
    this.open(round)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.depthFunc(gl.LEQUAL)
    gl.clearDepth(1)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.BLEND)
    this.lay('wrap', tubes.bodies, top)
    gl.disable(gl.DEPTH_TEST)
  }

  /** The two maps, by the names they have in the shaders. */
  get maps(): { wrap: Surface; pull: Surface } | null {
    const { round, soft } = this
    return round && soft ? { wrap: round, pull: soft[0] } : null
  }

  private open({ frame, width, height }: Surface) {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }

  private lay(which: 'wrap' | 'pull', count: number, top: number) {
    const { gl, strip, sheet, size } = this
    if (count === 0) return
    const rows = Array.from({ length: count }, (_, i) => [
      i,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    ])
    sendCopies(gl, strip, rows.flat())
    this.shader[which].use({ tubes: sheet, size, top })
    gl.bindVertexArray(strip.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, strip.corners, count)
  }

  private dropMaps() {
    const { gl } = this
    for (const map of [this.round, this.aim, ...(this.soft ?? [])]) {
      if (map) dropSurface(gl, map)
    }
    gl.deleteRenderbuffer(this.depth)
    this.round = null
    this.aim = null
    this.soft = null
  }

  drop() {
    this.dropMaps()
    this.sheet.drop()
  }
}

import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import { SCREEN } from '@/components/effects/koi/drawing/brush'
import {
  type Mesh,
  makeStrip,
  makeSurface,
  Shader,
  Sheet,
  type Surface,
} from '@/components/effects/koi/drawing/graphics'
import * as shaders from './lens-shaders'
import { ROWS, SPOTS, type Tubes, writeTubes } from './lens-tubes'
import {
  advance,
  cellsOf,
  drawCopies,
  dropSurfaces,
  openPicture,
  type Size,
  type SurfacePair,
  startBlending,
} from './passes'

/** Bodies, then legs. */
const MOST_TUBES = 8
/** Page pixels to one cell of the soft map. */
const PULL_CELL = 4
/**
 * Shares of the way in one tick: back to rest behind a body, which takes about
 * 0.8 s, and toward a body that is here.
 */
const PACE = [0.075, 0.34] as const

interface LensSurfaces {
  skin: Surface
  depth: WebGLRenderbuffer
  /** Where the page should be pulled to, and on its way there. */
  aim: Surface
  pull: SurfacePair
}

function makeLensSurfaces(
  gl: WebGL2RenderingContext,
  size: Size
): LensSurfaces {
  const skin = makeSurface(gl, ...cellsOf(size, 1), 'halves')
  const depth = gl.createRenderbuffer()
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth)
  gl.renderbufferStorage(
    gl.RENDERBUFFER,
    gl.DEPTH_COMPONENT16,
    skin.width,
    skin.height
  )
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_ATTACHMENT,
    gl.RENDERBUFFER,
    depth
  )
  const cells = cellsOf(size, PULL_CELL)
  const aim = makeSurface(gl, ...cells, 'halves')
  const pull: SurfacePair = [
    makeSurface(gl, ...cells, 'pair'),
    makeSurface(gl, ...cells, 'pair'),
  ]
  return { skin, depth, aim, pull }
}

/**
 * Bodies as solid lenses. Keeps two small maps of where the page is bent, for
 * the shaders that draw words, thin lines, films and photos.
 */
export class Lens {
  private readonly gl: WebGL2RenderingContext
  private readonly sheet: Sheet
  private readonly strip: Mesh
  private readonly shader: Record<'wrap' | 'pull' | 'close', Shader>
  private readonly last = new Float32Array(SPOTS * MOST_TUBES * ROWS * 4)
  private tubes: Tubes = { bodies: 0, all: 0 }
  private size: Size = [1, 1]
  private surfaces: LensSurfaces

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.sheet = new Sheet(gl, SPOTS, MOST_TUBES * ROWS)
    this.strip = makeStrip(gl, SPOTS - 1)
    this.shader = {
      wrap: new Shader(gl, shaders.WRAP_VERTEX, shaders.WRAP_FRAGMENT),
      pull: new Shader(gl, shaders.PULL_VERTEX, shaders.PULL_FRAGMENT),
      close: new Shader(gl, SCREEN, shaders.CLOSE),
    }
    this.surfaces = makeLensSurfaces(gl, this.size)
  }

  resize(size: Size) {
    this.dropLensSurfaces()
    this.size = size
    this.surfaces = makeLensSurfaces(this.gl, size)
  }

  /** Takes note of where the bodies are, once a tick. */
  record(figures: readonly AnimalBody[], hasJumped: boolean) {
    const { sheet, last } = this
    last.set(sheet.data)
    sheet.turn()
    const isNew = hasJumped || this.tubes.all === 0
    this.tubes = writeTubes(sheet, last, figures, MOST_TUBES, isNew)
    if (isNew) sheet.hold()
  }

  /** One tick: the page gives way under the bodies and closes behind them. */
  close(top: number, shift: number) {
    const { gl, sheet, size, tubes } = this
    const { aim, pull } = this.surfaces
    sheet.send(tubes.all * ROWS, 1)
    openPicture(gl, aim)
    startBlending(gl, 'added')
    this.drawTubes('pull', tubes.all, top)
    const values = { aim, shift: shift / size[1], pace: PACE }
    advance(gl, pull, this.shader.close, values)
  }

  /** The round skins, as they are between the last two ticks. */
  draw(top: number, share: number) {
    const { gl, sheet, tubes } = this
    sheet.send(tubes.all * ROWS, share)
    openPicture(gl, this.surfaces.skin)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.depthFunc(gl.LEQUAL)
    gl.clearDepth(1)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    this.drawTubes('wrap', tubes.bodies, top)
    gl.disable(gl.DEPTH_TEST)
  }

  /** The two maps, by the names they have in the shaders. */
  get maps() {
    const { skin, pull } = this.surfaces
    return { wrap: skin, pull: pull[0] }
  }

  private drawTubes(which: 'wrap' | 'pull', count: number, top: number) {
    if (count === 0) return
    const { gl, strip, sheet, size } = this
    drawCopies(gl, strip, count, this.shader[which], {
      tubes: sheet,
      size,
      top,
    })
  }

  private dropLensSurfaces() {
    const { skin, depth, aim, pull } = this.surfaces
    dropSurfaces(this.gl, [skin, aim, ...pull])
    this.gl.deleteRenderbuffer(depth)
  }

  drop() {
    this.dropLensSurfaces()
    this.sheet.drop()
  }
}

import { Shader, Studio, type Surface } from '@/components/effects/koi/graphics'
import { INK_STRIDE, type InkMesh } from './ink-mesh'
import { INK_FRAGMENT, INK_VERTEX } from './ink-shaders'
import { LEG_STRIDE, type LegMesh } from './leg-mesh'
import { LEG_FRAGMENT, LEG_VERTEX } from './leg-shaders'
import { LINKS, type Rope, SHEET_ROWS } from './rope'
import { BODY_FRAGMENT, BODY_VERTEX } from './skin-shaders'

const RINGS = 560
const SIDES = 28
/** Width of the dark line round everything, in pixels of the drawing. */
const OUTLINE = 5
/** It is never thinner than this on the screen. */
const LEAST_LINE = 0.9

/** What the eye sees: the middle of the picture, and how close it is. */
export interface Camera {
  x: number
  y: number
  /** Screen pixels for one pixel of the drawing. */
  zoom: number
}

interface Grid {
  array: WebGLVertexArrayObject
  corners: number
}

export interface Sight {
  size: readonly [number, number]
  camera: Camera
  /** Lightning on the skin, 0 to 1. */
  flash?: number
}

/** Everything on the creature, ready to draw. */
export interface Drawn {
  rope: Rope
  legs: LegMesh
  /** Strokes that stand among the body and the legs. */
  fins: InkMesh
  /** Strokes laid over each other in the order they were written. */
  head: InkMesh
  /** Light behind everything. */
  sky?: InkMesh
}

/** Draws the one creature on the graphics card. */
export class RopePainter {
  readonly gl: WebGL2RenderingContext
  readonly brush: Surface
  readonly tube: Grid
  private body: Shader
  private spine: WebGLTexture
  private leg: Shader
  private legs: Loose
  private ink: Shader
  private inks: Loose

  constructor(gl: WebGL2RenderingContext, brush: Surface) {
    this.gl = gl
    this.brush = brush
    this.body = new Shader(gl, BODY_VERTEX, BODY_FRAGMENT)
    this.tube = makeGrid(gl, RINGS, SIDES)
    this.spine = makeNumbers(gl, LINKS, SHEET_ROWS)
    this.leg = new Shader(gl, LEG_VERTEX, LEG_FRAGMENT)
    this.legs = makeLoose(gl, [3, 3, 2, 4], LEG_STRIDE)
    this.ink = new Shader(gl, INK_VERTEX, INK_FRAGMENT)
    this.inks = makeLoose(gl, [3, 2, 3, 4], INK_STRIDE)
  }

  /** Needs a frame with depth. Leaves blending and depth switched off. */
  draw(
    { rope, legs, fins, head, sky }: Drawn,
    { size, camera, flash = 0 }: Sight
  ) {
    const { gl, brush, body, tube, spine } = this
    gl.bindTexture(gl.TEXTURE_2D, spine)
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      LINKS,
      SHEET_ROWS,
      gl.RGBA,
      gl.FLOAT,
      rope.sheet
    )
    const outline = Math.max(OUTLINE, LEAST_LINE / camera.zoom)
    const view = {
      size,
      camera: [camera.x, camera.y, camera.zoom],
      brush,
      flash,
    }
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (sky && sky.used > 0) {
      gl.depthMask(false)
      this.ink.use(view)
      this.send(this.inks, sky, INK_STRIDE)
      gl.drawElements(gl.TRIANGLES, sky.used, gl.UNSIGNED_SHORT, 0)
      gl.depthMask(true)
    }
    gl.bindVertexArray(tube.array)
    gl.enable(gl.CULL_FACE)
    for (const swell of [outline, 0]) {
      gl.cullFace(swell > 0 ? gl.FRONT : gl.BACK)
      body.use({
        ...view,
        spine: { texture: spine, width: LINKS, height: SHEET_ROWS },
        swell,
        skin: rope.skin,
        pressA: legs.pressA,
        pressB: legs.pressB,
      })
      gl.drawElements(gl.TRIANGLES, tube.corners, gl.UNSIGNED_SHORT, 0)
    }
    this.send(this.legs, legs, LEG_STRIDE)
    for (const swell of [outline * 0.8, 0]) {
      gl.cullFace(swell > 0 ? gl.FRONT : gl.BACK)
      this.leg.use({ ...view, swell })
      gl.drawElements(gl.TRIANGLES, legs.used, gl.UNSIGNED_SHORT, 0)
    }
    gl.disable(gl.CULL_FACE)
    this.ink.use(view)
    this.send(this.inks, fins, INK_STRIDE)
    gl.drawElements(gl.TRIANGLES, fins.used, gl.UNSIGNED_SHORT, 0)
    gl.depthMask(false)
    this.send(this.inks, head, INK_STRIDE)
    gl.drawElements(gl.TRIANGLES, head.used, gl.UNSIGNED_SHORT, 0)
    gl.depthMask(true)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  /** Hands this frame's corners to the card. */
  private send(
    { array, corners }: Loose,
    mesh: Pick<InkMesh, 'data' | 'corners' | 'count' | 'used'>,
    stride: number
  ) {
    const { gl } = this
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, corners)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      mesh.data,
      gl.DYNAMIC_DRAW,
      0,
      mesh.count * stride
    )
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      mesh.corners,
      gl.DYNAMIC_DRAW,
      0,
      mesh.used
    )
  }

  drop() {
    const { gl } = this
    gl.deleteTexture(this.spine)
    for (const { program } of [this.body, this.leg, this.ink]) {
      gl.deleteProgram(program)
    }
  }
}

/** A sheet of squares with corners from 0 to 1 both ways. */
function makeGrid(
  gl: WebGL2RenderingContext,
  rings: number,
  sides: number
): Grid {
  const spots: number[] = []
  const corners: number[] = []
  for (let ring = 0; ring <= rings; ring++) {
    for (let i = 0; i <= sides; i++) {
      spots.push(ring / rings, i / sides)
      if (ring < rings && i < sides) {
        const a = ring * (sides + 1) + i
        const b = a + sides + 1
        corners.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  const array = gl.createVertexArray()
  gl.bindVertexArray(array)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spots), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array(corners),
    gl.STATIC_DRAW
  )
  gl.bindVertexArray(null)
  return { array, corners: corners.length }
}

/** Corners that are written anew each frame. */
interface Loose {
  array: WebGLVertexArrayObject
  corners: WebGLBuffer
}

function makeLoose(
  gl: WebGL2RenderingContext,
  parts: readonly number[],
  stride: number
): Loose {
  const array = gl.createVertexArray()
  const corners = gl.createBuffer()
  gl.bindVertexArray(array)
  gl.bindBuffer(gl.ARRAY_BUFFER, corners)
  let at = 0
  for (const [place, count] of parts.entries()) {
    gl.enableVertexAttribArray(place)
    gl.vertexAttribPointer(place, count, gl.FLOAT, false, stride * 4, at * 4)
    at += count
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bindVertexArray(null)
  return { array, corners }
}

/** Numbers the shaders can read, four to a cell. */
function makeNumbers(
  gl: WebGL2RenderingContext,
  width: number,
  height: number
): WebGLTexture {
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height)
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
    [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) {
    gl.texParameteri(gl.TEXTURE_2D, name, value)
  }
  return texture
}

export { Studio }

import {
  dropTarget,
  makeTarget,
  Program,
  type Target,
} from '@/components/effects/field/gl'
import { Painter } from './anatomy'
import { HEAD_PIXELS, paintHead } from './head'
import { CORNER_SIZE, Mesh } from './mesh'
import { clamp, mix, type Point, rise } from './numbers'
import * as shaders from './shaders'
import type { Swimmer } from './swimmer'
import type { Box, Words } from './words'

const CELL = 5
const BUMPS_EACH = 84
const HEAD_STEP = 0.012
const MOST_FLOATS = 8
const MOST_BANDS = 4

export interface Float extends Box {
  corner: number
}

export interface PondSize {
  width: number
  height: number
  ratio: number
}

interface Head {
  texture: WebGLTexture
  dragon: number
}

interface Picture {
  texture: WebGLTexture
  frame: WebGLFramebuffer
  width: number
  height: number
}

export interface View {
  /** Pixels from the top of the canvas to the top of the screen. */
  offset: number
  /** Pixels the page moved under the canvas since the last frame. */
  shift: number
  splash: (Point & { force: number }) | null
  floats: readonly Float[]
  /** Top and bottom of each light section. */
  bands: readonly (readonly [number, number])[]
}

/** Draws the swimmers, the water and the words the water bends. */
export class Pond {
  readonly gl: WebGL2RenderingContext
  size: PondSize = { width: 1, height: 1, ratio: 1 }
  private mesh = new Mesh()
  private painter = new Painter(this.mesh)
  private heads = new Map<Swimmer, Head>()
  headPen: CanvasRenderingContext2D | null
  private swimmerProgram: Program
  private bumpProgram: Program
  private waveProgram: Program
  private pondProgram: Program
  private wordsProgram: Program
  private corners: WebGLBuffer
  private shapes: WebGLVertexArrayObject
  private bumpBuffer: WebGLBuffer
  private bumpShapes: WebGLVertexArrayObject
  private empty: WebGLVertexArrayObject
  picture: Picture | null = null
  waves: [Target, Target] | null = null
  bumps: [Target, Target] | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    const high = 'precision highp float;\n'
    this.swimmerProgram = new Program(
      gl,
      high + shaders.SWIMMER_VERTEX,
      shaders.SWIMMER_FRAGMENT
    )
    this.bumpProgram = new Program(
      gl,
      high + shaders.BUMP_VERTEX,
      shaders.BUMP_FRAGMENT
    )
    this.waveProgram = new Program(
      gl,
      high + shaders.FULL_SCREEN,
      shaders.WAVE_FRAGMENT
    )
    this.pondProgram = new Program(
      gl,
      high + shaders.FULL_SCREEN,
      shaders.POND_FRAGMENT
    )
    this.wordsProgram = new Program(
      gl,
      high + shaders.WORDS_VERTEX,
      shaders.WORDS_FRAGMENT
    )
    const canvas = document.createElement('canvas')
    canvas.width = HEAD_PIXELS
    canvas.height = HEAD_PIXELS
    this.headPen = canvas.getContext('2d')

    this.corners = gl.createBuffer()
    this.shapes = gl.createVertexArray()
    gl.bindVertexArray(this.shapes)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
    const bytes = Float32Array.BYTES_PER_ELEMENT
    for (let i = 0; i < CORNER_SIZE / 4; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(
        i,
        4,
        gl.FLOAT,
        false,
        CORNER_SIZE * bytes,
        i * 4 * bytes
      )
    }
    this.bumpBuffer = gl.createBuffer()
    this.bumpShapes = gl.createVertexArray()
    gl.bindVertexArray(this.bumpShapes)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bumpBuffer)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 4 * bytes, 0)
    gl.vertexAttribDivisor(0, 1)
    this.empty = gl.createVertexArray()
    gl.bindVertexArray(this.empty)
  }

  resize(size: PondSize) {
    const { gl } = this
    this.size = size
    gl.canvas.width = Math.round(size.width * size.ratio)
    gl.canvas.height = Math.round(size.height * size.ratio)
    this.dropTargets()

    const wide = Math.ceil(size.width / CELL)
    const high = Math.ceil(size.height / CELL)
    this.waves = [makeTarget(gl, wide, high), makeTarget(gl, wide, high)]
    this.bumps = [makeTarget(gl, wide, high), makeTarget(gl, wide, high)]
    this.picture = this.makePicture(
      Math.round(size.width * Math.min(1.5, size.ratio)),
      Math.round(size.height * Math.min(1.5, size.ratio))
    )
  }

  draw(
    swimmers: readonly Swimmer[],
    words: readonly Words[],
    view: View,
    boxes: readonly Box[]
  ) {
    this.drawSwimmers(swimmers, view.offset)
    this.raiseBumps(swimmers, view.offset)
    this.moveWaves(view)
    this.paintPond(view)
    this.paintWords(words, view, boxes)
  }

  drop() {
    const { gl } = this
    this.dropTargets()
    for (const { texture } of this.heads.values()) gl.deleteTexture(texture)
    this.heads.clear()
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  private dropTargets() {
    const { gl, waves, bumps, picture } = this
    for (const target of [...(waves ?? []), ...(bumps ?? [])]) {
      dropTarget(gl, target)
    }
    if (picture) dropTarget(gl, picture)
  }

  private makePicture(width: number, height: number): Picture {
    const { gl } = this
    const texture = gl.createTexture()
    const frame = gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    const levels = Math.floor(Math.log2(Math.max(width, height))) + 1
    gl.texStorage2D(gl.TEXTURE_2D, Math.min(levels, 6), gl.RGBA8, width, height)
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0
    )
    return { texture, frame, width, height }
  }

  private headOf(swimmer: Swimmer): Head {
    const { gl, headPen } = this
    let head = this.heads.get(swimmer)
    if (head && Math.abs(head.dragon - swimmer.dragon) < HEAD_STEP) return head
    head ??= { texture: gl.createTexture(), dragon: 0 }
    head.dragon = swimmer.dragon
    this.heads.set(swimmer, head)
    if (!headPen) return head

    paintHead(headPen, swimmer.dragon, swimmer.coat)
    gl.bindTexture(gl.TEXTURE_2D, head.texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      headPen.canvas
    )
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return head
  }

  private drawSwimmers(swimmers: readonly Swimmer[], offset: number) {
    const { gl, picture, mesh, size } = this
    if (!picture) return
    const heads = new Map(
      swimmers.map((swimmer) => [swimmer, this.headOf(swimmer)])
    )
    gl.bindFramebuffer(gl.FRAMEBUFFER, picture.frame)
    gl.viewport(0, 0, picture.width, picture.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(this.shapes)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
    for (const swimmer of swimmers.toReversed()) {
      const head = heads.get(swimmer)
      if (!head) continue
      mesh.clear()
      this.painter.paint(swimmer.pose())
      gl.bufferData(
        gl.ARRAY_BUFFER,
        mesh.data.subarray(0, mesh.corners * CORNER_SIZE),
        gl.DYNAMIC_DRAW
      )
      this.swimmerProgram.use({
        head: { texture: head.texture } as Target,
        size: [size.width, size.height],
        offset,
      })
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, mesh.corners)
    }
    gl.bindVertexArray(this.empty)
    gl.disable(gl.BLEND)
    gl.bindTexture(gl.TEXTURE_2D, picture.texture)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  /** The bodies lift the water above them. */
  private raiseBumps(swimmers: readonly Swimmer[], offset: number) {
    const { gl, bumps, size } = this
    if (!bumps) return
    bumps.reverse()
    const now = bumps[0]
    const rows = new Float32Array(swimmers.length * BUMPS_EACH * 4)
    let at = 0
    for (const { spine, girth, dragon, speed } of swimmers) {
      const lift = clamp(speed / 120, 0.55, 1.25)
      for (let i = 0; i < BUMPS_EACH; i++) {
        const share = i / (BUMPS_EACH - 1)
        const { x, y } = spine.place(share * spine.length, 0)
        const slim = 1 - mix(0.7, 0.55, dragon) * rise(0.35, 1, share)
        const reach = Math.max(
          girth * mix(2.5, 2.7, dragon) * slim,
          (spine.length / BUMPS_EACH) * 5
        )
        rows.set([x, y + offset, reach, lift * slim * 0.62], at)
        at += 4
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, now.frame)
    gl.viewport(0, 0, now.width, now.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.MAX)
    gl.bindVertexArray(this.bumpShapes)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bumpBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, rows, gl.DYNAMIC_DRAW)
    this.bumpProgram.use({ size: [size.width, size.height] })
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, at / 4)
    gl.blendEquation(gl.FUNC_ADD)
    gl.bindVertexArray(this.empty)
    gl.disable(gl.BLEND)
  }

  private moveWaves({ shift, splash }: View) {
    const { gl, waves, bumps, size } = this
    if (!(waves && bumps)) return
    for (const round of [0, 1]) {
      const [from, to] = waves
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame)
      gl.viewport(0, 0, to.width, to.height)
      const isFirst = round === 0
      this.waveProgram.use({
        waves: from,
        bumps: bumps[0],
        before: bumps[1],
        texel: [1 / from.width, 1 / from.height],
        size: [size.width, size.height],
        shift: isFirst ? shift / size.height : 0,
        push: isFirst ? 0.8 : 0,
        splash:
          splash && isFirst
            ? [splash.x / size.width, splash.y / size.height, splash.force]
            : [0, 0, 0],
      })
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      waves.reverse()
    }
  }

  private shared({ floats, bands }: View) {
    const boxes = new Float32Array(MOST_FLOATS * 4)
    const corners = new Float32Array(MOST_FLOATS)
    for (const [i, box] of floats.slice(0, MOST_FLOATS).entries()) {
      boxes.set(
        [
          box.left + box.width / 2,
          box.top + box.height / 2,
          box.width / 2,
          box.height / 2,
        ],
        i * 4
      )
      corners[i] = box.corner
    }
    const edges = new Float32Array(MOST_BANDS * 2)
    for (const [i, band] of bands.slice(0, MOST_BANDS).entries()) {
      edges.set(band, i * 2)
    }
    return { floats: boxes, corners, bands: edges }
  }

  private paintPond(view: View) {
    const { gl, picture, waves, size } = this
    if (!(picture && waves)) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.pondProgram.use({
      clock: (performance.now() / 1000) % 600,
      swimmers: picture,
      waves: waves[0],
      size: [size.width, size.height],
      texel: [1 / waves[0].width, 1 / waves[0].height],
    })
    this.pondProgram.lists(this.shared(view))
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private paintWords(
    words: readonly Words[],
    view: View,
    boxes: readonly Box[]
  ) {
    const { gl, picture, waves, bumps, size } = this
    if (!(picture && waves && bumps)) return
    const lists = this.shared(view)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    for (const [index, block] of words.entries()) {
      const box = boxes[index]
      if (!(box && block.texture)) continue
      this.wordsProgram.use({
        words: { texture: block.texture } as Target,
        waves: waves[0],
        bumps: bumps[0],
        swimmers: picture,
        size: [size.width, size.height],
        texel: [1 / waves[0].width, 1 / waves[0].height],
        bend: clamp(block.fontSize / 105, 0.15, 1.15),
        blur: block.blur,
        veil: 1 - rise(20, 44, block.fontSize),
      })
      this.wordsProgram.lists({
        ...lists,
        box: new Float32Array([
          box.left,
          box.top + view.offset,
          box.width,
          box.height,
        ]),
      })
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    gl.disable(gl.BLEND)
  }
}

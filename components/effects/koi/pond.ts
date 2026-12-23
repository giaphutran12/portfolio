import { makeBrush } from './brush'
import { Easel } from './easel'
import type { Figure } from './figure'
import {
  dropSurface,
  type Mesh,
  makeStrip,
  makeSurface,
  Shader,
  Studio,
  type Surface,
  sendCopies,
} from './graphics'
import { clamp, mix, rise } from './numbers'
import * as shaders from './pond-shaders'
import type { River } from './river'
import { type Camera, type Drawn, RopePainter } from './rope/painter'
import type { HeadFile } from './sculpt/file'
import { type Wader, Water } from './water'
import type { Box, Words } from './words'

const WAVE_CELL = 7
const TRACE_CELL = 2.4
const QUIET_CELL = 6

export interface Float extends Box {
  corner: number
}

/** A place that asks for quiet. */
export interface Calm extends Box {
  /** How far around the box it still counts. */
  soft: number
  /** Share of the water it takes away. */
  water: number
  /** Share of a body's ink it takes away. */
  ink: number
}

/** A film the surface bends: its frame, and the picture playing in it. */
export interface Film extends Float {
  video: HTMLVideoElement
}

/** The last frame of a film that was copied, so none is copied twice. */
interface FilmPicture {
  texture: WebGLTexture
  at: number
}

export interface PondSize {
  width: number
  height: number
  ratio: number
}

export interface Look {
  /** Pixel of the water at the top of the canvas. */
  top: number
  /** Pixels the page moved under the canvas since the last frame. */
  shift: number
  eye: readonly [number, number]
  /** 0 ink wash, 1 shadow, 2 woodblock. */
  style: number
  /** The one great creature, and how it is seen. Null when it is away. */
  beast: { drawn: Drawn; camera: Camera; flash: number } | null
  /** The camera over the water. */
  lens: { scale: number; x: number; y: number; dry: number }
  /** Canvas pixel in the middle of the window. */
  middle: number
  /** Height of the flyer above the page, 0 in the water. */
  height: number
  /** How much river there is behind the words, 0 to 1. */
  river: number
  /** Between the last two ticks. */
  share: number
  /** 1 when the water may speak over the words, for the last burst. */
  loud: number
  floats: readonly Float[]
  bands: readonly (readonly [number, number])[]
  /** Boxes, in canvas pixels, where the water keeps quiet. */
  quiet: readonly Calm[]
  /** 1 when bodies fade behind words and pictures, 0 when they need not. */
  shy: number
  films: readonly Film[]
}

/** A push on the surface: where, how wide, which way, how much outward. */
export type Push = readonly [
  x: number,
  y: number,
  reach: number,
  fx: number,
  fy: number,
  bow: number,
]
/** A drop of ink: where, how wide, how much. */
export type Drip = readonly [x: number, y: number, reach: number, ink: number]

/** Draws the whole pond on one canvas over the page. */
export class Pond {
  readonly gl: WebGL2RenderingContext
  readonly water: Water
  size: PondSize = { width: 1, height: 1, ratio: 1 }
  private brush: Surface
  private easel: Easel
  private studio: Studio | null = null
  private ropes: RopePainter
  /** Where the great creature is drawn, in its own colours. */
  private den: Studio | null = null
  private nothing: Surface
  private waterPicture: Surface | null = null
  private waves: [Surface, Surface] | null = null
  private traces: [Surface, Surface] | null = null
  private pushes: Surface | null = null
  private quiet: Surface | null = null
  private splats: Mesh
  private empty: WebGLVertexArrayObject
  private shader: Record<
    'splat' | 'wave' | 'trace' | 'quiet' | 'compose' | 'film' | 'words',
    Shader
  >
  filmPictures = new Map<HTMLVideoElement, FilmPicture>()
  private clock = 0

  constructor(gl: WebGL2RenderingContext, river: River, head: HeadFile) {
    this.gl = gl
    this.brush = makeBrush(gl)
    this.easel = new Easel(gl, this.brush, head)
    this.ropes = new RopePainter(gl, this.brush)
    this.nothing = makeSurface(gl, 1, 1, 'bytes')
    this.water = new Water(gl, this.brush, river)
    this.splats = makeStrip(gl, 1)
    const full = (fragment: string) => new Shader(gl, shaders.SCREEN, fragment)
    this.shader = {
      splat: new Shader(gl, shaders.SPLAT_VERTEX, shaders.SPLAT_FRAGMENT),
      wave: full(shaders.WAVE),
      trace: full(shaders.TRACE),
      quiet: new Shader(gl, shaders.QUIET_VERTEX, shaders.QUIET_FRAGMENT),
      compose: full(shaders.COMPOSE),
      film: new Shader(gl, shaders.BOX_VERTEX, shaders.FILM),
      words: new Shader(gl, shaders.BOX_VERTEX, shaders.WORDS),
    }
    this.empty = gl.createVertexArray()
  }

  resize(size: PondSize) {
    const { gl } = this
    this.size = size
    gl.canvas.width = Math.round(size.width * size.ratio)
    gl.canvas.height = Math.round(size.height * size.ratio)
    this.dropPictures()
    const { width, height, ratio } = size
    const fine = Math.min(1.5, ratio)
    const plain = Math.min(1.25, ratio)
    const cells = (cell: number) =>
      [Math.ceil(width / cell), Math.ceil(height / cell)] as const
    this.studio = new Studio(
      gl,
      Math.round(width * fine),
      Math.round(height * fine),
      ratio > 1 ? 2 : 4
    )
    this.den = new Studio(
      gl,
      Math.round(width * fine),
      Math.round(height * fine),
      4
    )
    this.waterPicture = makeSurface(
      gl,
      Math.round(width * plain),
      Math.round(height * plain),
      'bytes'
    )
    const pair = (cell: number, kind: 'halves' | 'pair') => {
      const [wide, high] = cells(cell)
      return [
        makeSurface(gl, wide, high, kind),
        makeSurface(gl, wide, high, kind),
      ] as [Surface, Surface]
    }
    this.waves = pair(WAVE_CELL, 'halves')
    this.traces = pair(TRACE_CELL, 'pair')
    this.pushes = makeSurface(gl, ...cells(WAVE_CELL), 'halves')
    this.quiet = makeSurface(gl, ...cells(QUIET_CELL), 'bytes')
  }

  record(figures: readonly Figure[], hasJumped: boolean) {
    this.easel.record(figures, hasJumped)
  }

  /** One tick of the surface: bodies push it, ink rides on it. */
  stir(
    pushes: readonly Push[],
    drips: readonly Drip[],
    { top, shift, current }: { top: number; shift: number; current: number }
  ) {
    const { gl, waves, traces, size } = this
    if (!(waves && traces && this.pushes)) return
    this.clock += 1 / 60
    this.splat(
      this.pushes,
      pushes.map(([x, y, reach, fx, fy, bow]) => [
        x,
        y - top,
        reach,
        0,
        fx,
        fy,
        bow,
        0,
      ])
    )
    const [before, after] = waves
    this.fill(after)
    this.shader.wave.use({
      before,
      push: this.pushes,
      texel: [1 / before.width, 1 / before.height],
      shift: shift / size.height,
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    waves.reverse()

    this.splat(
      this.pushes,
      drips.map(([x, y, reach, ink]) => [
        x,
        y - top,
        Math.max(reach, WAVE_CELL * 0.8),
        0,
        0,
        0,
        0,
        ink,
      ])
    )
    const [old, fresh] = traces
    this.fill(fresh)
    this.shader.trace.use({
      before: old,
      waves: waves[0],
      drops: this.pushes,
      brush: this.brush,
      size: [size.width, size.height],
      texel: [1 / old.width, 1 / old.height],
      shift: shift / size.height,
      clock: this.clock,
      fall: current / 60,
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    traces.reverse()
  }

  private fill({ frame, width, height }: Surface) {
    const { gl } = this
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    gl.disable(gl.DEPTH_TEST)
    gl.bindVertexArray(this.empty)
  }

  private splat(target: Surface, rows: number[][]) {
    const { gl, size } = this
    this.fill(target)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (rows.length === 0) return
    sendCopies(gl, this.splats, rows.flat())
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    this.shader.splat.use({ size: [size.width, size.height] })
    gl.bindVertexArray(this.splats.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rows.length)
    gl.disable(gl.BLEND)
  }

  draw(
    figures: readonly Figure[],
    swimmers: readonly Wader[],
    look: Look,
    words: readonly Words[],
    boxes: readonly Box[]
  ) {
    const { gl, studio, size } = this
    if (!studio) return
    const bands = new Float32Array(8)
    for (const [i, band] of look.bands.slice(0, 4).entries()) {
      bands.set(band, i * 2)
    }
    const view = [size.width, size.height] as const
    studio.open()
    this.easel.draw(
      figures,
      {
        size: view,
        top: look.top,
        eye: look.eye,
        look: look.style,
        fire: 0,
        bands,
      },
      look.share
    )
    studio.close()
    this.paintBeast(look)
    this.paintWater(look, swimmers)
    this.hush(look.quiet)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(this.empty)
    for (const film of look.films) this.bendFilm(film)
    this.compose(look, bands)
    this.paintWords(look, bands, words, boxes)
    gl.disable(gl.BLEND)
  }

  private paintBeast({ beast }: Look) {
    const { den, size } = this
    if (!(den && beast)) return
    den.open()
    this.ropes.draw(beast.drawn, {
      size: [size.width, size.height],
      camera: beast.camera,
      flash: beast.flash,
    })
    den.close()
  }

  private beastPicture({ beast }: Look): Surface {
    return beast && this.den ? this.den.picture : this.nothing
  }

  private paintWater(look: Look, swimmers: readonly Wader[]) {
    const { gl, waterPicture, size } = this
    if (!waterPicture) return
    this.fill(waterPicture)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.water.draw(
      { size: [size.width, size.height], top: look.top },
      swimmers,
      look.river
    )
  }

  private hush(boxes: readonly Calm[]) {
    const { gl, quiet, size } = this
    if (!quiet) return
    this.fill(quiet)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (boxes.length === 0) return
    sendCopies(
      gl,
      this.splats,
      boxes.flatMap(({ left, top, width, height, soft, water, ink }) => [
        left + width / 2,
        top + height / 2,
        width / 2,
        height / 2,
        soft,
        water,
        ink,
        0,
      ])
    )
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.MAX)
    this.shader.quiet.use({ size: [size.width, size.height] })
    gl.bindVertexArray(this.splats.array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, boxes.length)
    gl.blendEquation(gl.FUNC_ADD)
    gl.disable(gl.BLEND)
  }

  private holes({ floats }: Look) {
    const boxes = new Float32Array(shaders.MOST_FLOATS * 4)
    const corners = new Float32Array(shaders.MOST_FLOATS)
    for (const [i, box] of floats.slice(0, shaders.MOST_FLOATS).entries()) {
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
    return { floats: boxes, corners }
  }

  private compose(look: Look, bands: Float32Array) {
    const { gl, studio, waterPicture, traces, waves, quiet, brush, size } = this
    if (!(studio && waterPicture && traces && waves && quiet)) return
    const high = clamp(look.height / 400, -0.2, 2)
    this.shader.compose.use({
      ink: studio.picture,
      water: waterPicture,
      trace: traces[0],
      waves: waves[0],
      quiet,
      brush,
      size: [size.width, size.height],
      top: look.top,
      bands,
      ...this.holes(look),
      clock: this.clock,
      loud: look.loud,
      shy: look.shy,
      beast: this.beastPicture(look),
      flash: look.beast?.flash ?? 0,
      lens: [
        look.lens.scale,
        look.lens.x,
        look.lens.y,
        clamp(Math.abs(look.lens.scale - 1) * 6 + Math.abs(look.lens.y) / 90),
      ],
      middle: look.middle,
      dry: look.lens.dry,
      shade: [mix(6, 90, high * 0.5), mix(12, 190, high * 0.5)],
      shadeSoft: look.height === 0 ? 2.2 : mix(2.6, 4.6, clamp(high)),
    })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private newFilm(video: HTMLVideoElement): FilmPicture {
    const { gl } = this
    const picture = { texture: gl.createTexture(), at: -1 }
    this.filmPictures.set(video, picture)
    gl.bindTexture(gl.TEXTURE_2D, picture.texture)
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const) {
      gl.texParameteri(gl.TEXTURE_2D, name, value)
    }
    return picture
  }

  private bendFilm(film: Film) {
    const { gl, waves, size } = this
    const { video } = film
    if (!waves || video.readyState < 2 || !video.videoWidth) return
    const picture = this.filmPictures.get(video) ?? this.newFilm(video)
    const { texture } = picture
    if (picture.at !== video.currentTime) {
      picture.at = video.currentTime
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
    }
    const wide = video.videoWidth / video.videoHeight
    const frame = film.width / film.height
    this.shader.film.use({
      film: { texture, width: 1, height: 1 },
      waves: waves[0],
      size: [size.width, size.height],
      box: [film.left, film.top, film.width, film.height],
      crop: wide > frame ? [frame / wide, 1] : [1, wide / frame],
      corner: film.corner,
    })
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** Lets go of pictures of films that are no longer bent. */
  forgetFilms(kept: ReadonlySet<HTMLVideoElement>) {
    for (const [video, { texture }] of this.filmPictures) {
      if (kept.has(video)) continue
      this.gl.deleteTexture(texture)
      this.filmPictures.delete(video)
    }
  }

  private paintWords(
    look: Look,
    bands: Float32Array,
    words: readonly Words[],
    boxes: readonly Box[]
  ) {
    const { gl, studio, waves, traces, quiet, size } = this
    if (!(studio && waves && traces && quiet)) return
    const holes = this.holes(look)
    for (const [i, block] of words.entries()) {
      const box = boxes[i]
      if (!(box && block.texture)) continue
      this.shader.words.use({
        words: { texture: block.texture, width: 1, height: 1 },
        waves: waves[0],
        ink: studio.picture,
        beast: this.beastPicture(look),
        trace: traces[0],
        quiet,
        shy: look.shy,
        brush: this.brush,
        clock: this.clock,
        size: [size.width, size.height],
        box: [box.left, box.top, box.width, box.height],
        top: look.top,
        bands,
        ...holes,
        bend: clamp(block.fontSize / 64, 0.22, 1.5),
        blur: block.blur,
        veil: 1 - rise(20, 44, block.fontSize),
      })
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }

  private dropPictures() {
    const { gl } = this
    this.studio?.drop()
    this.den?.drop()
    for (const picture of [
      this.waterPicture,
      this.pushes,
      this.quiet,
      ...(this.waves ?? []),
      ...(this.traces ?? []),
    ]) {
      if (picture) dropSurface(gl, picture)
    }
  }

  drop() {
    const { gl } = this
    this.dropPictures()
    this.forgetFilms(new Set())
    this.easel.drop()
    this.ropes.drop()
    dropSurface(gl, this.nothing)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

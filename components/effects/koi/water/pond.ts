import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import type { Painter } from '@/components/effects/koi/drawing/animal-painter'
import { brushSurface, SCREEN } from '@/components/effects/koi/drawing/brush'
import {
  dropSurface,
  type Mesh,
  makeStrip,
  makeSurface,
  Shader,
  type Surface,
  type Texture,
} from '@/components/effects/koi/drawing/graphics'
import type { BorderLine } from '@/components/effects/koi/page-parts/border-lines'
import type { Words } from '@/components/effects/koi/page-parts/word-pictures'
import type { Box } from '@/components/effects/koi/shared/box'
import type { DrawnFood } from '@/components/effects/koi/shared/food'
import { mix, rise } from '@/components/effects/koi/shared/numbers'

import { type Film, FilmPictures, type Float, shapeOf } from './film-pictures'
import { Lens } from './lens'
import {
  cellsOf,
  drawBox,
  drawScreen,
  drawSpots,
  dropSurfaces,
  openPicture,
  type Size,
  startBlending,
  stopBlending,
} from './passes'
import * as shaders from './pond-shaders'
import * as prints from './print-shaders'
import type { River } from './river'
import { type FallView, Water } from './water-strokes'
import { type Drip, type Push, WaterSurface } from './water-surface'

const QUIET_CELL = 6
/** Pixels of the drawn picture for one of the page, at most. */
const SHARPEST = { animals: 1.5, water: 1.25 } as const
/** Paint is judged over so many page pixels, wider than one scale. */
const BROAD = 9
/** So near a stroke the scales leave room for it, in page pixels. */
const QUIET_BAND = 2
/** From so much paint on a body does it count as painted, for the letters. */
const PAINTED = { small: 0.3, large: 0.4 } as const
/** Share of the travelling wave that small and large letters follow. */
const SWAY = { small: 1.2, large: 1.7 } as const
/** Of a picture only what is beside a body is seen, so that bends more. */
const PICTURE_BEND = 1.4
/** Small letters bend by this share, so a line at an edge can be read. */
const SMALL_BEND = 0.5
/** In the air it is farther off, so its shadow is too, and softer. */
const SHADOW = {
  swimming: { shade: [5, 9], shadeSoft: 2.6 },
  flying: { shade: [9.125, 17.325], shadeSoft: 3.75 },
} as const

/** A light section: where it is, and its own colour, 0 to 1 each. */
export interface Band {
  start: number
  end: number
  ground: readonly [number, number, number]
}

/** A thin line of the page, and where it is on the canvas. */
export interface Line extends Box {
  paint: BorderLine['paint']
}

/** A block of words, and where it is on the canvas. */
export interface Print {
  words: Words
  box: Box
}

export interface PondSize {
  width: number
  height: number
  ratio: number
}

export interface Look {
  /** Pixel of the water at the top of the canvas. */
  top: number
  /** The fall through the camera, or null where there is none. */
  fall: FallView | null
  isFlying: boolean
  /** How much river there is behind the words, 0 to 1. */
  river: number
  /** Between the last two ticks. */
  share: number
  /**
   * How far the window has moved since the moment at `share`. The bodies go
   * along with the window, so they are drawn that much farther down the page.
   */
  ahead: number
  floats: readonly Float[]
  bands: readonly Band[]
  /** Boxes, in canvas pixels, where the water keeps quiet. */
  quiet: readonly Box[]
  /** Share of the loose ink that keeps away from words, 0 to 1. */
  tidy: number
  films: readonly Film[]
  rules: readonly Line[]
  prints: readonly Print[]
}

const middleAndHalf = ({ left, top, width, height }: Box) => [
  left + width / 2,
  top + height / 2,
  width / 2,
  height / 2,
]

const edgesOf = ({ left, top, width, height }: Box) => [
  left,
  top,
  width,
  height,
]

/** A shader's list has a fixed length: what is missing is 0, the rest is cut. */
const listOf = (length: number, numbers: readonly number[]) =>
  Float32Array.from({ length }, (_, i) => numbers[i] ?? 0)

const holesOf = (floats: readonly Float[]) => ({
  floats: listOf(shaders.MOST_FLOATS * 4, floats.flatMap(middleAndHalf)),
  corners: listOf(
    shaders.MOST_FLOATS,
    floats.map(({ corner }) => corner)
  ),
})

const paperOf = (bands: readonly Band[]) => ({
  bands: listOf(
    8,
    bands.flatMap(({ start, end }) => [start, end])
  ),
  grounds: listOf(
    12,
    bands.flatMap(({ ground }) => ground)
  ),
})

/** Draws the whole pond on one canvas over the page. */
export class Pond {
  readonly gl: WebGL2RenderingContext
  readonly brush: Surface
  readonly water: Water
  size: PondSize = { width: 1, height: 1, ratio: 1 }
  painter: Painter | null = null
  private readonly surface: WaterSurface
  private readonly lens: Lens
  private readonly pictures: FilmPictures
  private readonly spots: Mesh
  private readonly nothing: Surface
  private readonly shader: Record<
    'quiet' | 'compose' | 'film' | 'words' | 'rule',
    Shader
  >
  private waterPicture: Surface
  private quiet: Surface

  /** Starts all shaders. Nothing may be drawn before they are ready. */
  constructor(gl: WebGL2RenderingContext, river: River) {
    this.gl = gl
    this.brush = brushSurface(gl)
    this.water = new Water(gl, this.brush, river)
    this.surface = new WaterSurface(gl, this.brush)
    this.lens = new Lens(gl)
    this.pictures = new FilmPictures(gl)
    this.spots = makeStrip(gl, 1)
    this.nothing = makeSurface(gl, 1, 1, 'bytes')
    this.waterPicture = makeSurface(gl, 1, 1, 'bytes')
    this.quiet = makeSurface(gl, 1, 1, 'bytes')
    this.shader = {
      quiet: new Shader(gl, shaders.QUIET_VERTEX, shaders.QUIET_FRAGMENT),
      compose: new Shader(gl, SCREEN, shaders.COMPOSE),
      film: new Shader(gl, prints.BOX_VERTEX, prints.FILM),
      words: new Shader(gl, prints.BOX_VERTEX, prints.WORDS),
      rule: new Shader(gl, prints.BOX_VERTEX, prints.RULE),
    }
  }

  private get area(): Size {
    return [this.size.width, this.size.height]
  }

  /** The size of a picture with so many pixels for one of the page, at most. */
  private pixelsAt(sharpest: number): Size {
    const { width, height, ratio } = this.size
    const sharpness = Math.min(sharpest, ratio)
    return [Math.round(width * sharpness), Math.round(height * sharpness)]
  }

  resize(size: PondSize) {
    const { gl, lens, painter, surface } = this
    this.size = size
    this.resizeCanvas()
    dropSurfaces(gl, [this.waterPicture, this.quiet])
    this.waterPicture = makeSurface(
      gl,
      ...this.pixelsAt(SHARPEST.water),
      'bytes'
    )
    this.quiet = makeSurface(gl, ...cellsOf(this.area, QUIET_CELL), 'bytes')
    painter?.resize(...this.pixelsAt(SHARPEST.animals), size.ratio > 1 ? 2 : 4)
    surface.resize(this.area)
    lens.resize(this.area)
  }

  /** A canvas is emptied when its size is set, even to the same one. */
  private resizeCanvas() {
    const { canvas } = this.gl
    const [width, height] = this.pixelsAt(this.size.ratio)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
  }

  record(
    figures: readonly AnimalBody[],
    hasJumped: boolean,
    food: readonly DrawnFood[]
  ) {
    this.painter?.record(figures, hasJumped, food)
    this.lens.record(figures, hasJumped)
  }

  /** One tick: bodies stir the water and the ink in it, and bend the page. */
  stir(
    pushes: readonly Push[],
    drips: readonly Drip[],
    move: { top: number; shift: number; current: number }
  ) {
    this.surface.stir(pushes, drips, { ...move, clock: this.water.clock })
    this.lens.close(move.top, move.shift)
  }

  draw(figures: readonly AnimalBody[], look: Look) {
    const { gl } = this
    /** The bodies and the bend they make in the words move as one. */
    const top = look.top - look.ahead
    this.painter?.draw(figures, { size: this.area, top }, look.share)
    this.drawWater(look)
    this.markQuiet(look.quiet)
    this.lens.draw(top, look.share)

    const scene = this.sceneOf(look)
    openPicture(gl, null)
    startBlending(gl, 'over')
    for (const film of look.films) this.drawFilm(film, scene)
    drawScreen(gl, this.shader.compose, scene)
    for (const line of look.rules) this.drawLine(line, scene)
    for (const print of look.prints) this.drawWords(print, scene)
    stopBlending(gl)
  }

  private drawWater({ top, river, fall }: Look) {
    openPicture(this.gl, this.waterPicture)
    this.water.draw({ size: this.area, top }, river, fall)
  }

  private markQuiet(boxes: readonly Box[]) {
    const { gl, quiet, spots: mesh, area: size } = this
    const { quiet: shader } = this.shader
    const rows = boxes.map((box) => [...middleAndHalf(box), 0, 0, 0, 0])
    drawSpots(gl, quiet, 'strongest', { mesh, shader, size }, rows)
  }

  private get ink(): Texture {
    return this.painter?.picture ?? this.nothing
  }

  /** What every shader over the page may ask for. */
  private sceneOf({ top, tidy, bands, floats, isFlying }: Look) {
    const { size, surface } = this
    return {
      ...this.lens.maps,
      waves: surface.waves,
      trace: surface.trace,
      ink: this.ink,
      water: this.waterPicture,
      quiet: this.quiet,
      brush: this.brush,
      clock: this.water.clock,
      size: this.area,
      ratio: size.ratio,
      top,
      tidy,
      broad: Math.log2(BROAD * Math.min(SHARPEST.animals, size.ratio)),
      ...paperOf(bands),
      ...holesOf(floats),
      ...(isFlying ? SHADOW.flying : SHADOW.swimming),
    }
  }

  private drawFilm(film: Film, scene: ReturnType<Pond['sceneOf']>) {
    const picture = this.pictures.read(film, scene)
    if (!picture) return
    const { texture, yields } = picture
    const shape = shapeOf(film.media)
    const frame = film.width / film.height
    drawBox(this.gl, this.shader.film, {
      ...scene,
      ...holesOf(film.buttons),
      film: { texture, width: 1, height: 1 },
      box: edgesOf(film),
      room: prints.ROOM,
      crop: shape > frame ? [frame / shape, 1] : [1, shape / frame],
      lean: film.lean,
      corner: film.corner,
      bend: PICTURE_BEND * yields,
      sway: SWAY.small * yields,
    })
  }

  /** Lets go of pictures of films and photos that are no longer bent. */
  forgetFilms(kept: ReadonlySet<Film['media']>) {
    this.pictures.keepOnly(kept)
  }

  private drawLine(line: Line, scene: ReturnType<Pond['sceneOf']>) {
    drawBox(this.gl, this.shader.rule, {
      ...scene,
      box: edgesOf(line),
      room: prints.ROOM,
      least: PAINTED.large,
      paint: line.paint,
    })
  }

  /** Words lie over everything, in whichever ink can be read. */
  private drawWords({ words, box }: Print, scene: ReturnType<Pond['sceneOf']>) {
    const { texture, fontSize, density } = words
    if (!texture) return
    const large = rise(20, 60, fontSize)
    drawBox(this.gl, this.shader.words, {
      ...scene,
      words: { texture, width: 1, height: 1 },
      box: edgesOf(box),
      room: 0,
      least: mix(PAINTED.small, PAINTED.large, large),
      bend: mix(SMALL_BEND, 1, large),
      sway: mix(SWAY.small, SWAY.large, large),
      halo: Math.log2(density * QUIET_BAND),
    })
  }

  drop() {
    const { gl } = this
    dropSurfaces(gl, [this.waterPicture, this.quiet])
    this.surface.drop()
    this.forgetFilms(new Set())
    this.painter?.drop()
    this.lens.drop()
    dropSurface(gl, this.nothing)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

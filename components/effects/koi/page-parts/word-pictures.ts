import type { Box } from '@/components/effects/koi/shared/box'
import type { Words } from './find-words'
import { layoutGrid, type Pen, writeNode } from './letter-pen'
import { copyPicture, makePictureTexture } from './picture-textures'
import { sharpnessOf, snapTo } from './screen-pixels'
import { putUnder } from './under-water'

/** Room round a block for its letters to bend in. */
export const PADDING = 44
/** Letters are drawn finer than the screen, as the lens makes them larger. */
const FINER = 2
/** So many pixels a picture may have. Very large headings get the plain size. */
const MOST_PIXELS = 7.5e6
/** Samples along the squeezed side of a letter. */
const ALONG = 8

function signatureOf(element: HTMLElement): string {
  const swapped = element.querySelectorAll<HTMLElement>('[data-glyph]')
  const glyphs = Array.from(swapped, ({ dataset }) => dataset.glyph).join('')
  return `${element.offsetWidth}x${element.offsetHeight}${glyphs}`
}

/** The size of a block with its room, before any scaling. */
const roomySize = ({ offsetWidth, offsetHeight }: HTMLElement) => ({
  width: offsetWidth + PADDING * 2,
  height: offsetHeight + PADDING * 2,
})

const scaleOf = ({ offsetWidth }: HTMLElement, { width }: DOMRect) =>
  offsetWidth ? width / offsetWidth : 1

/** Pixels of the picture for one of the page: twice the screen, if it fits. */
function densityFor(
  element: HTMLElement,
  sharpness: number,
  longestPx: number
): number {
  const { width, height } = roomySize(element)
  const fine = sharpness * FINER
  const fits =
    width * height * fine * fine <= MOST_PIXELS &&
    Math.max(width, height) * fine <= longestPx
  return fits ? fine : sharpness
}

/** The box of the picture on screen: the block and some room to bend in. */
export function boxOf({ element, size }: Words, pixelRatio: number): Box {
  const box = element.getBoundingClientRect()
  const sharpness = sharpnessOf(pixelRatio)
  const scale = scaleOf(element, box)
  const { width, height } = size ?? roomySize(element)
  return {
    left: snapTo(box.left, sharpness) - PADDING * scale,
    top: snapTo(box.top, sharpness) - PADDING * scale,
    width: width * scale,
    height: height * scale,
  }
}

function smoothFromFarAndAside(gl: WebGL2RenderingContext) {
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR
  )
  const slanted = gl.getExtension('EXT_texture_filter_anisotropic')
  if (!slanted) return
  gl.texParameteri(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, ALONG)
}

/** Keeps pictures of the words near the fish, and hides the real ones there. */
export class WordPictures {
  private readonly gl: WebGL2RenderingContext
  private readonly canvas = document.createElement('canvas')
  private readonly context: CanvasRenderingContext2D | null
  private readonly longestPx: number
  private canTake = true
  private pixelRatio = 1
  private grid: number | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    this.longestPx = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    /** Only a canvas inside the page draws letters as thin as the page does. */
    this.canvas.style.cssText =
      'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none'
    this.canvas.setAttribute('aria-hidden', 'true')
    document.body.append(this.canvas)
    this.context = this.canvas.getContext('2d')
  }

  /** A new frame begins: one new picture may be taken in it. */
  turn(pixelRatio: number) {
    this.canTake = true
    this.pixelRatio = pixelRatio
  }

  /** Takes a picture ahead of time, when this frame has none to take. */
  prepare(words: Words) {
    if (this.canTake && !words.texture) this.take(words)
  }

  /**
   * Puts a block under water. Returns false when it cannot be drawn now. New
   * pictures cost time, so there is only one in each frame.
   */
  sink(words: Words): boolean {
    if (!this.isUpToDate(words)) {
      const mayTake = this.canTake || words.isUnder
      if (!(mayTake && this.take(words))) return false
    }
    putUnder(words, true)
    return true
  }

  private isUpToDate({ texture, signature, element }: Words) {
    return texture !== null && signature === signatureOf(element)
  }

  forget(words: Words) {
    putUnder(words, false)
    this.gl.deleteTexture(words.texture)
    words.texture = null
  }

  drop() {
    this.canvas.remove()
  }

  private take(words: Words): boolean {
    this.canTake = false
    const { gl, canvas, context, pixelRatio, longestPx } = this
    const { element } = words
    const box = element.getBoundingClientRect()
    if (!(context && box.width && element.offsetWidth)) return false

    const density = densityFor(element, sharpnessOf(pixelRatio), longestPx)
    this.writeLetters(context, element, density)
    words.size = {
      width: canvas.width / density,
      height: canvas.height / density,
    }
    words.density = density / scaleOf(element, box)
    words.signature = signatureOf(element)
    words.texture ??= makePictureTexture(gl)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    copyPicture(gl, words.texture, canvas)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    smoothFromFarAndAside(gl)
    return true
  }

  private writeLetters(
    context: CanvasRenderingContext2D,
    element: HTMLElement,
    density: number
  ) {
    const { canvas, pixelRatio } = this
    const { width, height } = roomySize(element)
    canvas.width = Math.ceil(width * density)
    canvas.height = Math.ceil(height * density)
    const room = PADDING * density
    context.setTransform(density, 0, 0, density, room, room)
    context.textBaseline = 'alphabetic'
    this.grid ??= layoutGrid(pixelRatio)
    const box = element.getBoundingClientRect()
    const pen: Pen = {
      context,
      left: snapTo(box.left, sharpnessOf(pixelRatio)),
      top: snapTo(box.top, sharpnessOf(pixelRatio)),
      scale: scaleOf(element, box),
      grid: this.grid,
    }
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) writeNode(pen, walker.currentNode as Text)
  }
}

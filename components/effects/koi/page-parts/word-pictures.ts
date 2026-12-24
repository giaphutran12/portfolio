import type { Box } from '@/components/effects/koi/shared/box'
import type { Words } from './find-words'
import { layoutGrid, type Pen, writeNode } from './letter-pen'
import { copyPicture, makePictureTexture } from './picture-textures'
import { sharpnessOf, snapTo } from './screen-pixels'
import { putUnder } from './under-water'

export const PADDING = 44
const FINER = 2
const MOST_PIXELS = 7.5e6
const ALONG = 8

function signatureOf(element: HTMLElement): string {
  const swapped = element.querySelectorAll<HTMLElement>('[data-glyph]')
  const glyphs = Array.from(swapped, ({ dataset }) => dataset.glyph).join('')
  return `${element.offsetWidth}x${element.offsetHeight}${glyphs}`
}

const roomySize = ({ offsetWidth, offsetHeight }: HTMLElement) => ({
  width: offsetWidth + PADDING * 2,
  height: offsetHeight + PADDING * 2,
})

const scaleOf = ({ offsetWidth }: HTMLElement, { width }: DOMRect) =>
  offsetWidth ? width / offsetWidth : 1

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
    this.canvas.style.cssText =
      'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none'
    this.canvas.setAttribute('aria-hidden', 'true')
    document.body.append(this.canvas)
    this.context = this.canvas.getContext('2d')
  }

  turn(pixelRatio: number) {
    this.canTake = true
    this.pixelRatio = pixelRatio
  }

  prepare(words: Words) {
    if (this.canTake && !words.texture) this.take(words)
  }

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
    const { canvas, context, pixelRatio, longestPx } = this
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
    this.sendCanvas(words)
    return true
  }

  private sendCanvas(words: Words) {
    const { gl, canvas } = this
    words.texture ??= makePictureTexture(gl)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    copyPicture(gl, words.texture, canvas)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    smoothFromFarAndAside(gl)
  }

  private writeLetters(
    context: CanvasRenderingContext2D,
    element: HTMLElement,
    density: number
  ) {
    const { canvas } = this
    const { width, height } = roomySize(element)
    canvas.width = Math.ceil(width * density)
    canvas.height = Math.ceil(height * density)
    const room = PADDING * density
    context.setTransform(density, 0, 0, density, room, room)
    context.textBaseline = 'alphabetic'
    const pen = this.penFor(context, element)
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) writeNode(pen, walker.currentNode as Text)
  }

  private penFor(context: CanvasRenderingContext2D, element: HTMLElement): Pen {
    this.grid ??= layoutGrid(this.pixelRatio)
    const box = element.getBoundingClientRect()
    const sharpness = sharpnessOf(this.pixelRatio)
    return {
      context,
      left: snapTo(box.left, sharpness),
      top: snapTo(box.top, sharpness),
      scale: scaleOf(element, box),
      grid: this.grid,
    }
  }
}

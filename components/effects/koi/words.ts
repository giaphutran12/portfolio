export const PADDING = 44
const SHARPEST = 2
/** Letters are drawn finer than the screen, as the lens makes them larger. */
const FINER = 2
/** So many pixels a picture may have. Very large headings get the plain size. */
const MOST_PIXELS = 7.5e6
/** Samples along the squeezed side of a letter. */
const ALONG = 8
const UNDER_WATER = 'data-under-water'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** One block of real text, and a picture of it for the water to bend. */
export interface Words {
  element: HTMLElement
  fontSize: number
  texture: WebGLTexture | null
  /** Changes when the text does, so the picture is taken again. */
  signature: string
  /** Pixels of the picture for one of the page. */
  density: number
  isUnder: boolean
  /** Each line of letters, from the top left corner of the block. */
  lines: Box[]
  /** The size of the picture in CSS pixels, before any scaling. */
  size: { width: number; height: number } | null
}

function blockOf(node: Node): HTMLElement | null {
  let element = node.parentElement
  while (element && getComputedStyle(element).display.startsWith('inline')) {
    element = element.parentElement
  }
  return element
}

/** Every block that directly holds words, inside `root`. */
export function findWords(root: HTMLElement): Words[] {
  const found = new Set<HTMLElement>()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const node = walker.currentNode
    if (!node.textContent?.trim()) continue
    if (node.parentElement?.closest('svg, video, [data-floats], .sr-only')) {
      continue
    }
    const block = blockOf(node)
    if (block) found.add(block)
  }
  return Array.from(found)
    .filter(
      (element) => ![...found].some((e) => e !== element && e.contains(element))
    )
    .map((element) => ({
      element,
      fontSize: Number.parseFloat(getComputedStyle(element).fontSize),
      texture: null,
      signature: '',
      density: 1,
      isUnder: false,
      size: null,
      lines: linesOf(element),
    }))
}

/** Where the letters really are. A block is often much wider than its text. */
function linesOf(element: HTMLElement): Box[] {
  const home = element.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(element)
  const lines: Box[] = []
  for (const { left, top, width, height } of range.getClientRects()) {
    if (width < 2) continue
    const line = lines.find(
      (other) => Math.abs(other.top - (top - home.top)) < height * 0.5
    )
    const x = left - home.left
    if (!line) {
      lines.push({ left: x, top: top - home.top, width, height })
      continue
    }
    const right = Math.max(line.left + line.width, x + width)
    line.left = Math.min(line.left, x)
    line.width = right - line.left
  }
  return lines
}

function signatureOf(element: HTMLElement): string {
  const swapped = element.querySelectorAll<HTMLElement>('[data-glyph]')
  const glyphs = Array.from(swapped, ({ dataset }) => dataset.glyph).join('')
  return `${element.offsetWidth}x${element.offsetHeight}${glyphs}`
}

const sharpness = () => Math.min(window.devicePixelRatio, SHARPEST)

/** Pixels of the picture for one of the page: twice the screen, if it fits. */
function densityFor(
  { offsetWidth, offsetHeight }: HTMLElement,
  gl: WebGL2RenderingContext
): number {
  const plain = sharpness()
  const wide = (offsetWidth + PADDING * 2) * plain * FINER
  const high = (offsetHeight + PADDING * 2) * plain * FINER
  const most = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  const fits = wide * high <= MOST_PIXELS && Math.max(wide, high) <= most
  return fits ? plain * FINER : plain
}

/** Lands on whole pixels, as the browser does with letters. */
function snap(value: number): number {
  const ratio = sharpness()
  return Math.round(value * ratio) / ratio
}

/** The box of the picture on screen: the block and some room to bend in. */
export function boxOf({ element, size }: Words): Box {
  const { left, top, width } = element.getBoundingClientRect()
  const scale = element.offsetWidth ? width / element.offsetWidth : 1
  const room = PADDING * scale
  const wide = size?.width ?? element.offsetWidth + PADDING * 2
  const high = size?.height ?? element.offsetHeight + PADDING * 2
  return {
    left: snap(left) - room,
    top: snap(top) - room,
    width: wide * scale,
    height: high * scale,
  }
}

interface Pen {
  context: CanvasRenderingContext2D
  left: number
  top: number
  scale: number
  /** Lines of text stand on whole steps of this. */
  grid: number
}

const REACHES = new Map<string, { up: number; down: number }>()

/**
 * How many whole steps the browser lays text out in for one page pixel: as many
 * as the screen has, or one, when it only zooms the finished page. A border of
 * half a pixel tells which: it can only be drawn that thin on the finer grid.
 */
function layoutGrid(): number {
  const probe = document.createElement('i')
  probe.style.cssText =
    'position:absolute;visibility:hidden;border-top:0.5px solid'
  document.body.append(probe)
  const thin = Number.parseFloat(getComputedStyle(probe).borderTopWidth)
  probe.remove()
  return thin > 0 && thin < 1 ? window.devicePixelRatio : 1
}

/** How far a font reaches over and under its line, rounded as in the page. */
function reachOf({ context, grid: ratio }: Pen, style: CSSStyleDeclaration) {
  const size = Number.parseFloat(style.fontSize) * ratio
  const font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`
  const known = REACHES.get(`${font} ${ratio}`)
  if (known) return known
  const before = context.font
  context.font = font
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } =
    context.measureText('x')
  context.font = before
  const reach = { up: Math.round(up) / ratio, down: Math.round(down) / ratio }
  REACHES.set(`${font} ${ratio}`, reach)
  return reach
}

function setFont({ context }: Pen, style: CSSStyleDeclaration) {
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  context.fillStyle = style.color
  if ('letterSpacing' in context) {
    context.letterSpacing =
      style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
  }
}

function writePiece(
  pen: Pen,
  node: Text,
  [start, end]: readonly [number, number],
  reach: ReturnType<typeof reachOf>
) {
  const range = document.createRange()
  range.setStart(node, start)
  range.setEnd(node, end)
  const rects = range.getClientRects()
  if (rects.length > 1 && end - start > 1) {
    for (let i = start; i < end; i++) writePiece(pen, node, [i, i + 1], reach)
    return
  }
  const rect = rects[0]
  if (!rect?.width) return
  const { context, scale, grid } = pen
  const text = node.data.slice(start, end)
  const { up, down } = reach
  const extra = rect.height / scale - up - down
  const base = rect.top + (up + extra / 2) * scale
  context.fillText(
    text,
    (rect.left - pen.left) / scale,
    (Math.round(base * grid) / grid - pen.top) / scale
  )
}

function writeNode(pen: Pen, node: Text) {
  const parent = node.parentElement
  if (!parent || parent.closest('.sr-only')) return
  const style = getComputedStyle(parent)
  const letter = parent.closest<HTMLElement>('[data-glyph]')
  if (letter?.dataset.glyph) {
    writeGlyph(pen, letter, letter.dataset.glyph)
    return
  }
  setFont(pen, style)
  const reach = reachOf(pen, style)
  const pieces = 'letterSpacing' in pen.context ? /\S+/g : /\S/g
  for (const { index, 0: piece } of node.data.matchAll(pieces)) {
    writePiece(pen, node, [index, index + piece.length], reach)
  }
  const linked = parent.closest('a')
  if (linked) underline(pen, linked)
}

/** The Japanese letter that stands in while the name scrambles. */
function writeGlyph(pen: Pen, letter: HTMLElement, glyph: string) {
  const style = getComputedStyle(letter, '::after')
  const rect = letter.getBoundingClientRect()
  const size = Number.parseFloat(style.fontSize)
  setFont(pen, style)
  pen.context.textAlign = 'center'
  pen.context.fillText(
    glyph,
    (rect.left + rect.width / 2 - pen.left) / pen.scale,
    (rect.top + rect.height / 2 - pen.top) / pen.scale + size * 0.5
  )
  pen.context.textAlign = 'left'
}

function underline(pen: Pen, link: HTMLElement) {
  const style = getComputedStyle(link)
  if (!style.textDecorationLine.includes('underline')) return
  const { context, scale } = pen
  const thick = Number.parseFloat(style.textDecorationThickness) || 1
  const below = Number.parseFloat(style.textUnderlineOffset) || 2
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } =
    context.measureText('x')
  const range = document.createRange()
  range.selectNodeContents(link)
  context.fillStyle = style.textDecorationColor
  for (const rect of range.getClientRects()) {
    const base =
      (rect.top + rect.height / 2 - pen.top) / scale + (up - down) / 2
    context.fillRect(
      (rect.left - pen.left) / scale,
      base + below,
      rect.width / scale,
      thick
    )
  }
}

/** Keeps pictures of the words near the fish, and hides the real ones there. */
export class WordPictures {
  private gl: WebGL2RenderingContext
  private canvas = document.createElement('canvas')
  context: CanvasRenderingContext2D | null

  private canTake = true
  private grid: number | null = null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    /** Only a canvas inside the page draws letters as thin as the page does. */
    this.canvas.style.cssText =
      'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none'
    this.canvas.setAttribute('aria-hidden', 'true')
    document.body.append(this.canvas)
    this.context = this.canvas.getContext('2d')
  }

  /** A new frame begins: one new picture may be taken in it. */
  turn() {
    this.canTake = true
  }

  /** Takes a picture ahead of time, when this frame has none to take. */
  prepare(words: Words) {
    if (!this.canTake || words.texture) return
    this.canTake = false
    if (this.take(words)) words.signature = signatureOf(words.element)
  }

  /**
   * Puts a block under water. Returns false when it cannot be drawn now. New
   * pictures cost time, so there is only one in each frame.
   */
  sink(words: Words): boolean {
    const signature = signatureOf(words.element)
    if (!(words.texture && words.signature === signature)) {
      if (!(this.canTake || words.isUnder)) return false
      this.canTake = false
      if (!this.take(words)) return false
      words.signature = signature
    }
    if (!words.isUnder) {
      words.isUnder = true
      words.element.setAttribute(UNDER_WATER, '')
    }
    return true
  }

  surface(words: Words) {
    if (!words.isUnder) return
    words.isUnder = false
    words.element.removeAttribute(UNDER_WATER)
  }

  forget(words: Words) {
    this.surface(words)
    this.gl.deleteTexture(words.texture)
    words.texture = null
  }

  drop() {
    this.canvas.remove()
  }

  private take(words: Words): boolean {
    const { gl, canvas, context } = this
    const { element } = words
    const box = element.getBoundingClientRect()
    if (!(context && box.width && element.offsetWidth)) return false

    const ratio = densityFor(element, gl)
    canvas.width = Math.ceil((element.offsetWidth + PADDING * 2) * ratio)
    canvas.height = Math.ceil((element.offsetHeight + PADDING * 2) * ratio)
    words.size = { width: canvas.width / ratio, height: canvas.height / ratio }
    const scale = box.width / element.offsetWidth
    context.setTransform(ratio, 0, 0, ratio, PADDING * ratio, PADDING * ratio)
    context.textBaseline = 'alphabetic'
    this.grid ??= layoutGrid()
    const pen: Pen = {
      context,
      left: snap(box.left),
      top: snap(box.top),
      scale,
      grid: this.grid,
    }
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) writeNode(pen, walker.currentNode as Text)

    words.texture ??= gl.createTexture()
    words.density = ratio / scale
    gl.bindTexture(gl.TEXTURE_2D, words.texture)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR
    )
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    const slanted = gl.getExtension('EXT_texture_filter_anisotropic')
    if (slanted) {
      gl.texParameteri(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, ALONG)
    }
    return true
  }
}

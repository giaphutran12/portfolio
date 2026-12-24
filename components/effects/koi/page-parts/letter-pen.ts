/** Writes the letters of a block on a canvas, each where the page has it. */
export interface Pen {
  context: CanvasRenderingContext2D
  left: number
  top: number
  scale: number
  /** Lines of text stand on whole steps of this. */
  grid: number
}

interface Reach {
  up: number
  down: number
}

const REACHES = new Map<string, Reach>()

const fontOf = (style: CSSStyleDeclaration, size = style.fontSize) =>
  `${style.fontStyle} ${style.fontWeight} ${size} ${style.fontFamily}`

/** How far a font reaches over and under its line. */
function measureFont(context: CanvasRenderingContext2D, font: string): Reach {
  const before = context.font
  context.font = font
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } =
    context.measureText('x')
  context.font = before
  return { up, down }
}

/** The same, rounded as in the page. */
function reachOf({ context, grid }: Pen, style: CSSStyleDeclaration): Reach {
  const font = fontOf(style, `${Number.parseFloat(style.fontSize) * grid}px`)
  const known = REACHES.get(`${font} ${grid}`)
  if (known) return known
  const { up, down } = measureFont(context, font)
  const reach = { up: Math.round(up) / grid, down: Math.round(down) / grid }
  REACHES.set(`${font} ${grid}`, reach)
  return reach
}

function setFont({ context }: Pen, style: CSSStyleDeclaration) {
  context.font = fontOf(style)
  context.fillStyle = style.color
  if ('letterSpacing' in context) {
    context.letterSpacing =
      style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
  }
}

/** A piece that is broken over two lines is written letter by letter. */
function writePiece(
  pen: Pen,
  node: Text,
  [start, end]: readonly [number, number],
  reach: Reach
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
  const extra = rect.height / scale - reach.up - reach.down
  const base = rect.top + (reach.up + extra / 2) * scale
  context.fillText(
    text,
    (rect.left - pen.left) / scale,
    (Math.round(base * grid) / grid - pen.top) / scale
  )
}

export function writeNode(pen: Pen, node: Text) {
  const parent = node.parentElement
  if (!parent || parent.closest('.sr-only')) return
  const letter = parent.closest<HTMLElement>('[data-glyph]')
  if (letter?.dataset.glyph) writeGlyph(pen, letter, letter.dataset.glyph)
  else writeText(pen, node, parent)
}

function writeText(pen: Pen, node: Text, parent: HTMLElement) {
  const style = getComputedStyle(parent)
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

function underline({ context, left, top, scale }: Pen, link: HTMLElement) {
  const style = getComputedStyle(link)
  if (!style.textDecorationLine.includes('underline')) return
  const thick = Number.parseFloat(style.textDecorationThickness) || 1
  const below = Number.parseFloat(style.textUnderlineOffset) || 2
  const { up, down } = measureFont(context, fontOf(style))
  const range = document.createRange()
  range.selectNodeContents(link)
  context.fillStyle = style.textDecorationColor
  for (const rect of range.getClientRects()) {
    const middle = (rect.top + rect.height / 2 - top) / scale
    const line = middle + (up - down) / 2 + below
    const start = (rect.left - left) / scale
    context.fillRect(start, line, rect.width / scale, thick)
  }
}

/**
 * How many whole steps the browser lays text out in for one page pixel: as many
 * as the screen has, or one, when it only zooms the finished page. A border of
 * half a pixel tells which: it can only be drawn that thin on the finer grid.
 */
export function layoutGrid(pixelRatio: number): number {
  const probe = document.createElement('i')
  probe.style.cssText =
    'position:absolute;visibility:hidden;border-top:0.5px solid'
  document.body.append(probe)
  const thin = Number.parseFloat(getComputedStyle(probe).borderTopWidth)
  probe.remove()
  return thin > 0 && thin < 1 ? pixelRatio : 1
}

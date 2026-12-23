import { CLOSES, OPENS, type Spot, veilOn, type Way } from './veil-paint'

interface Point {
  readonly tall: Spot
  readonly wide: Spot
}

interface Passage {
  /** The spot the eye goes to, in shares of the drawing. */
  focus: Point
  /** How close it comes before the veil has closed. */
  zoom: number
}

const at = (x: number, y: number): Spot => ({ x: x / 100, y: y / 100 })

const PASSAGES: Record<Way, Passage> = {
  /** The flame of the lamp. */
  chess: { focus: { tall: at(57, 75.6), wide: at(29.6, 71.5) }, zoom: 9 },
  /** The lit window. */
  parley: { focus: { tall: at(47.1, 63.4), wide: at(27.8, 59.4) }, zoom: 11 },
  /** The cross in the floor. */
  around: { focus: { tall: at(52, 85), wide: at(29, 84) }, zoom: 1.5 },
  /** The cross on the table. */
  upright: { focus: { tall: at(44, 67), wide: at(25.5, 57) }, zoom: 3.2 },
  /** The glint on the mask. */
  baldwin: { focus: { tall: at(58.9, 56.4), wide: at(34.1, 24.7) }, zoom: 4 },
}

/** The next scene comes to rest from so much closer. */
const STARTS_AT = 1.22
const SETTLES = OPENS + 0.8
/** The veil is soft, so a phone need not draw every pixel of it. */
const MOST_PIXELS = { tall: 600_000, wide: 1_200_000 } as const
const LONGEST_TICK = 0.1

/** A scene on the stage: the drawing, and the box around it that moves. */
export interface Shot {
  way: Way
  box: HTMLElement
}

/** Where a spot of the drawing is, once the slow move over it has ended. */
function spotOn(stage: HTMLElement, { box }: Shot, spot: Spot): Spot {
  const drawing = box.firstElementChild ?? box
  const seen = drawing.getBoundingClientRect()
  const whole = stage.getBoundingClientRect()
  return {
    x: (seen.left + seen.width * spot.x - whole.left) / whole.width,
    y: (seen.top + seen.height * spot.y - whole.top) / whole.height,
  }
}

const percent = (share: number) => `${(share * 100).toFixed(2)}%`

/** Turns the spot into the fixed point of every zoom of this box. */
function holdAt(stage: HTMLElement, box: HTMLElement, { x, y }: Spot) {
  const left = x * stage.clientWidth - box.offsetLeft
  const top = y * stage.clientHeight - box.offsetTop
  box.style.transformOrigin = `${percent(left / box.offsetWidth)} ${percent(top / box.offsetHeight)}`
}

/**
 * Goes from one scene into the next: the eye moves to one spot of the drawing,
 * a veil comes out of it, and as it clears the next scene is there.
 * Returns what stops it, or null where there is no WebGL.
 */
export function crossOver(
  stage: HTMLElement,
  leaving: Shot,
  arriving: Shot,
  {
    isWide,
    onCovered,
    onEnd,
  }: {
    isWide: boolean
    /** Nothing of either scene can be seen: they change places. */
    onCovered: () => void
    onEnd: () => void
  }
): (() => void) | null {
  const shape = isWide ? 'wide' : 'tall'
  const passage = PASSAGES[leaving.way]
  const from = spotOn(stage, leaving, passage.focus[shape])
  const to = spotOn(stage, arriving, PASSAGES[arriving.way].focus[shape])

  const canvas = document.createElement('canvas')
  const pixels = stage.clientWidth * stage.clientHeight
  const sharp = Math.min(
    window.devicePixelRatio,
    Math.sqrt(MOST_PIXELS[shape] / pixels)
  )
  canvas.width = Math.max(1, Math.round(stage.clientWidth * sharp))
  canvas.height = Math.max(1, Math.round(stage.clientHeight * sharp))
  const veil = veilOn(canvas, leaving.way, from, to)
  if (!veil) return null
  stage.append(canvas)

  holdAt(stage, leaving.box, from)
  holdAt(stage, arriving.box, to)
  const moves = [
    leaving.box.animate(
      [{ transform: 'none' }, { transform: `scale(${passage.zoom})` }],
      {
        duration: CLOSES * 1000,
        easing: 'cubic-bezier(0.55, 0, 0.8, 0.45)',
        fill: 'both',
      }
    ),
    arriving.box.animate(
      [{ transform: `scale(${STARTS_AT})` }, { transform: 'none' }],
      {
        duration: SETTLES * 1000,
        delay: CLOSES * 1000,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'both',
      }
    ),
  ]
  for (const move of moves) move.pause()

  let frame = 0
  let last = performance.now()
  let time = 0
  let isCovered = false
  const stop = () => {
    cancelAnimationFrame(frame)
    for (const move of moves) move.cancel()
    veil.end()
    canvas.remove()
  }
  /** One clock for the veil and both scenes, so a slow moment cannot part them. */
  const tick = (now: number) => {
    time += Math.min((now - last) / 1000, LONGEST_TICK)
    last = now
    for (const move of moves) move.currentTime = time * 1000
    if (time < CLOSES + OPENS) veil.draw(time)
    else canvas.style.visibility = 'hidden'
    if (!isCovered && time >= CLOSES) {
      isCovered = true
      onCovered()
    }
    if (time >= CLOSES + SETTLES) {
      stop()
      onEnd()
      return
    }
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return stop
}

import { everyFrame, fitCanvas } from './canvas'
import type { Shape } from './screen'
import { type Spot, type Veil, veilOn } from './veil-paint'
import { CLOSES, OPENS, type Way } from './veil-ways'

interface Passage {
  /** The spot the eye goes to, in shares of the drawing. */
  focus: Readonly<Record<Shape, Spot>>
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
const LONGEST_TICK_SECONDS = 0.1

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

/** A zoom that waits for the clock of the veil to move it on. */
function zoom(
  box: HTMLElement,
  [from, to]: readonly [string, string],
  timing: KeyframeAnimationOptions
): Animation {
  const move = box.animate([{ transform: from }, { transform: to }], {
    ...timing,
    fill: 'both',
  })
  move.pause()
  return move
}

const comeCloser = ({ box, way }: Shot) =>
  zoom(box, ['none', `scale(${PASSAGES[way].zoom})`], {
    duration: CLOSES * 1000,
    easing: 'cubic-bezier(0.55, 0, 0.8, 0.45)',
  })

const comeToRest = ({ box }: Shot) =>
  zoom(box, [`scale(${STARTS_AT})`, 'none'], {
    duration: SETTLES * 1000,
    delay: CLOSES * 1000,
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  })

/** A veil over the whole stage, on a canvas of its own. */
function hangVeil(
  stage: HTMLElement,
  shape: Shape,
  way: Way,
  from: Spot,
  to: Spot
): Veil | null {
  const canvas = document.createElement('canvas')
  const pixels = stage.clientWidth * stage.clientHeight
  fitCanvas(canvas, stage, { sharpest: Math.sqrt(MOST_PIXELS[shape] / pixels) })
  const veil = veilOn(canvas, way, from, to)
  if (!veil) return null
  stage.append(canvas)
  return {
    draw(time) {
      if (time < CLOSES + OPENS) veil.draw(time)
      else canvas.style.visibility = 'hidden'
    },
    end() {
      veil.end()
      canvas.remove()
    },
  }
}

interface Crossing {
  shape: Shape
  leaving: Shot
  arriving: Shot
  /** Nothing of either scene can be seen: they change places. */
  onCovered: () => void
  onEnd: () => void
}

/**
 * Goes from one scene into the next: the eye moves to one spot of the drawing,
 * a veil comes out of it, and as it clears the next scene is there.
 * Returns what stops it, or null where there is no WebGL.
 */
export function crossOver(
  stage: HTMLElement,
  { shape, leaving, arriving, onCovered, onEnd }: Crossing
): (() => void) | null {
  const from = spotOn(stage, leaving, PASSAGES[leaving.way].focus[shape])
  const to = spotOn(stage, arriving, PASSAGES[arriving.way].focus[shape])
  const veil = hangVeil(stage, shape, leaving.way, from, to)
  if (!veil) return null
  holdAt(stage, leaving.box, from)
  holdAt(stage, arriving.box, to)
  const moves = [comeCloser(leaving), comeToRest(arriving)]

  /** One clock for the veil and both scenes, so a slow moment cannot part them. */
  let time = 0
  const goOn = (seconds: number) => {
    const wasCovered = time >= CLOSES
    time += seconds
    for (const move of moves) move.currentTime = time * 1000
    veil.draw(time)
    if (!wasCovered && time >= CLOSES) onCovered()
    if (time < CLOSES + SETTLES) return
    stop()
    onEnd()
  }
  const stopClock = everyFrame(goOn, LONGEST_TICK_SECONDS)
  const stop = () => {
    stopClock()
    for (const move of moves) move.cancel()
    veil.end()
  }
  return stop
}

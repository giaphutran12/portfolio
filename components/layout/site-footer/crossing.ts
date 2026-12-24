import { everyFrame, fitCanvas } from './canvas'
import { type Shape, shapeNow } from './screen'
import { type Spot, veilOn } from './veil-paint'
import { CLOSES, OPENS, type Way } from './veil-ways'

const at = (x: number, y: number): Spot => [x / 100, y / 100]

/** The spot the eye goes to, in shares of the drawing, and how close it comes. */
const PASSAGES: Record<Way, { focus: Record<Shape, Spot>; zoom: number }> = {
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
const COMES_CLOSER = {
  duration: CLOSES * 1000,
  easing: 'cubic-bezier(0.55, 0, 0.8, 0.45)',
}
const COMES_TO_REST = {
  duration: SETTLES * 1000,
  delay: CLOSES * 1000,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
}
/** The veil is soft, so a phone need not draw every pixel of it. */
const MOST_PIXELS = { tall: 600_000, wide: 1_200_000 } as const
const LONGEST_TICK_SECONDS = 0.1

type Shot = NonNullable<ReturnType<typeof shotOf>>

function shotOf(stage: HTMLElement, way: Way) {
  const drawing = stage.querySelector(`[data-scene="${way}"]`)
  const box = drawing?.parentElement
  if (!(drawing && box)) return null
  const [across, down] = PASSAGES[way].focus[shapeNow()]
  const seen = drawing.getBoundingClientRect()
  const whole = stage.getBoundingClientRect()
  const x = (seen.left + seen.width * across - whole.left) / whole.width
  const y = (seen.top + seen.height * down - whole.top) / whole.height
  const spot: Spot = [x, y]
  return { box, spot }
}

const percent = (share: number) => `${(share * 100).toFixed(2)}%`

function zoom(
  stage: HTMLElement,
  { box, spot }: Shot,
  transform: string[],
  timing: KeyframeAnimationOptions
): Animation {
  const left = spot[0] * stage.clientWidth - box.offsetLeft
  const top = spot[1] * stage.clientHeight - box.offsetTop
  box.style.transformOrigin = `${percent(left / box.offsetWidth)} ${percent(top / box.offsetHeight)}`
  const move = box.animate({ transform }, { ...timing, fill: 'both' })
  move.pause()
  return move
}

function canvasOver(stage: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const pixels = stage.clientWidth * stage.clientHeight
  fitCanvas(canvas, stage, Math.sqrt(MOST_PIXELS[shapeNow()] / pixels))
  return canvas
}

/**
 * Goes from one scene into the next: the eye moves to one spot of the drawing,
 * a veil comes out of it, and as it clears the next scene is there.
 * Returns what stops it, or null where there is no WebGL.
 */
export function crossOver(
  stage: HTMLElement,
  leaving: Way,
  arriving: Way,
  /** Nothing of either scene can be seen: they change places. */
  onCovered: () => void,
  onEnd: () => void
): (() => void) | null {
  const [from, to] = [shotOf(stage, leaving), shotOf(stage, arriving)]
  if (!(from && to)) return null
  const canvas = canvasOver(stage)
  const veil = veilOn(canvas, leaving, from.spot, to.spot)
  if (!veil) return null
  stage.append(canvas)
  stage.dataset.veiled = 'true'
  const closer = `scale(${PASSAGES[leaving].zoom})`
  const moves = [
    zoom(stage, from, ['none', closer], COMES_CLOSER),
    zoom(stage, to, [`scale(${STARTS_AT})`, 'none'], COMES_TO_REST),
  ]

  /** One clock for the veil and both scenes, so a slow moment cannot part them. */
  let time = 0
  const goOn = (seconds: number) => {
    const wasCovered = time >= CLOSES
    time += seconds
    for (const move of moves) move.currentTime = time * 1000
    if (time < CLOSES + OPENS) veil.draw(time)
    else canvas.style.visibility = 'hidden'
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
    canvas.remove()
    delete stage.dataset.veiled
  }
  return stop
}

import type { FieldMessage, FieldReport, SwimmerSpot } from './messages'
import {
  isElsewhere,
  isOverThePage,
  leavingShare,
  plainOpacity,
  sizeOf,
} from './place'
import { announce, SWIMMERS_EVENT } from './signal'
import { addCanvas } from './still-layer'

const SMALL_SCREEN = 800
const FORCE_KEY = 'field-force'

/** Set localStorage 'field-force' to 'yes' to test on a machine without a GPU. */
function isForced() {
  try {
    return window.localStorage.getItem(FORCE_KEY) === 'yes'
  } catch {
    return false
  }
}

export class LiveLayer {
  private layer: HTMLElement
  private canvas: HTMLCanvasElement
  private worker: Worker
  private observer: ResizeObserver
  private gone = new AbortController()
  private scrollY = window.scrollY
  private isAway = false

  constructor(layer: HTMLElement) {
    this.layer = layer
    this.canvas = addCanvas(layer)
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    })
    this.listenToWorker()
    this.start()
    this.observer = new ResizeObserver(() =>
      this.send({ type: 'resize', size: sizeOf(layer) })
    )
    this.observer.observe(layer)
    this.settle()
    this.listenToPage()
  }

  end() {
    this.observer.disconnect()
    this.gone.abort()
    announce(false)
    this.worker.terminate()
    this.canvas.remove()
  }

  private send(message: FieldMessage, transfer: Transferable[] = []) {
    this.worker.postMessage(message, transfer)
  }

  private start() {
    const canvas = this.canvas.transferControlToOffscreen()
    const small = window.innerWidth < SMALL_SCREEN
    this.send({ type: 'start', canvas, canForce: isForced(), small }, [canvas])
  }

  private listenToWorker() {
    this.worker.addEventListener('message', this.onReport)
    this.worker.addEventListener('error', () => {
      console.warn('[field] the drawing worker stopped')
      this.layer.dataset.renderer = 'stopped'
      announce(false)
    })
  }

  private listenToPage() {
    const how = { passive: true, signal: this.gone.signal }
    window.addEventListener('scroll', this.onScroll, how)
    window.addEventListener('pointermove', this.onMove, how)
    window.addEventListener('pointerdown', this.onDown, how)
    window.addEventListener('touchstart', this.onTouch, how)
    window.addEventListener('touchmove', this.onTouch, how)
    window.addEventListener('touchend', this.onLeave, how)
    window.addEventListener('touchcancel', this.onLeave, how)
    window.addEventListener(SWIMMERS_EVENT, this.onSwimmers, how)
    document.documentElement.addEventListener('pointerleave', this.onLeave, how)
    document.addEventListener('visibilitychange', this.settle, how)
  }

  private settle = () => {
    const leaving = leavingShare()
    const isPlain = this.layer.dataset.renderer === 'plain'
    const opacity = isPlain ? plainOpacity() : 1
    this.isAway = isElsewhere() || (isPlain && leaving >= 1)
    this.layer.style.opacity = String(this.isAway ? 0 : opacity)
    this.layer.dataset.over = isOverThePage() && !isPlain ? 'yes' : 'no'
    const isVisible = !(document.hidden || this.isAway)
    this.send({ type: 'mood', leaving, isVisible })
  }

  private onReport = ({ data }: MessageEvent<FieldReport>) => {
    this.layer.dataset.renderer = data.name
    announce(data.name === 'webgl')
    console.info(`[field] drawing with ${data.name}`)
    this.settle()
  }

  private onScroll = () => {
    const by = window.scrollY - this.scrollY
    this.scrollY = window.scrollY
    this.settle()
    if (by !== 0 && leavingShare() < 1) this.send({ type: 'scroll', by })
  }

  /** A mouse moves more often than the screen draws. Nothing of it is lost. */
  private onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    const between = event.getCoalescedEvents?.() ?? []
    this.trace(between.length > 0 ? between : [event])
  }

  private onTouch = ({ touches }: TouchEvent) => {
    if (touches[0]) this.trace([touches[0]])
  }

  private trace(spots: readonly { clientX: number; clientY: number }[]) {
    if (this.isAway) return
    const places = spots.flatMap(({ clientX, clientY }) => [clientX, clientY])
    this.send({ type: 'trace', places })
  }

  private onLeave = () => this.send({ type: 'leave' })

  private onDown = ({ clientX: x, clientY: y, isPrimary }: PointerEvent) => {
    if (isPrimary && !this.isAway) this.send({ type: 'drop', x, y })
  }

  private onSwimmers = ({ detail }: CustomEvent<readonly SwimmerSpot[]>) =>
    this.send({ type: 'swimmers', swimmers: detail })
}

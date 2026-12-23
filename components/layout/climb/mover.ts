import Lenis from 'lenis'
import {
  beginningOf,
  type Mover,
  type Place,
  readPlace,
  scrollAt,
  topFor,
} from '@/lib/climb'
import { LEFT_AT } from '@/lib/climb-start'
import { Finger, GLIDE } from './finger'
import { belongsTo, strideOf } from './keys'

/** How much of the way that is left goes by in one sixtieth of a second. */
const SOFTNESS = 0.16
const TRAVEL_SECONDS = 1.2
const REST_MS = 160
const settle = (share: number) => 1 - (1 - share) ** 4

/** A box in the way that can still roll by itself, such as the chat. */
function rollsInside(event: WheelEvent | TouchEvent, by: number) {
  for (const node of event.composedPath()) {
    if (node === document.body || !(node instanceof HTMLElement)) continue
    const room = node.scrollHeight - node.clientHeight
    if (room <= 0) continue
    if (!['auto', 'scroll'].includes(getComputedStyle(node).overflowY)) continue
    if (by > 0 ? node.scrollTop < room - 1 : node.scrollTop > 0) return true
  }
  return false
}

const isInDialog = (target: EventTarget | null) =>
  target instanceof Element && target.closest('[role="dialog"]') !== null

/** While the page is covered or the menu is open nothing moves. */
function isLocked() {
  const { dataset, classList } = document.documentElement
  return dataset.opening === 'yes' || classList.contains('overflow-hidden')
}

/**
 * Turns the wheel and the keys over, moves the page, and keeps the reader at
 * the same words when the page grows above or below them.
 */
export class PageMover implements Mover {
  private lenis: Lenis
  private place: Place | null = null
  private aim: HTMLElement | null = null
  private resting = 0
  private laidFor = ''
  private observer: ResizeObserver
  private closing = new AbortController()
  private finger = new Finger()

  constructor() {
    this.lenis = new Lenis({
      autoRaf: true,
      lerp: SOFTNESS,
      syncTouch: true,
      virtualScroll: (data) => this.turn(data),
    })
    this.observer = new ResizeObserver(() => this.keep())
    this.observer.observe(document.body)
    const { signal } = this.closing
    window.addEventListener('scroll', this.note, { passive: true, signal })
    window.addEventListener('keydown', this.press, { signal })
    window.addEventListener('popstate', this.comeBack, { signal })
    document.addEventListener('click', this.follow, { capture: true, signal })
    window.addEventListener('pagehide', this.leave, { signal })
    this.note()
    if (document.readyState === 'complete') this.readdress()
    else window.addEventListener('load', this.readdress, { once: true, signal })
  }

  /** Wheel down is on along the story, and that is up the page. */
  private turn(data: { deltaY: number; event: WheelEvent | TouchEvent }) {
    const { event, deltaY } = data
    if ('touches' in event) return this.drag(data, event)
    if (event.ctrlKey) return false
    if (rollsInside(event, deltaY)) return false
    if (isInDialog(event.target) || isLocked()) {
      event.preventDefault()
      return false
    }
    this.aim = null
    data.deltaY = -deltaY
    return true
  }

  /** A finger that goes up is on along the story, just as the wheel down. */
  private drag(data: { deltaY: number }, event: TouchEvent): boolean {
    const { finger, lenis } = this
    const { type, touches, target, timeStamp } = event
    if (type === 'touchend') {
      const glide = finger.end(timeStamp)
      finger.isDragging = false
      if (glide !== 0) {
        lenis.scrollTo(lenis.targetScroll - glide, {
          programmatic: false,
          lerp: GLIDE,
        })
      }
      return false
    }
    const [touch] = touches
    if (!touch || touches.length > 1 || isInDialog(target) || isLocked()) {
      finger.begin(touch?.clientY ?? 0, timeStamp)
      return false
    }
    if (type === 'touchstart') {
      finger.begin(touch.clientY, timeStamp)
      /** Lenis stops the page under a finger that comes down. */
      return true
    }
    finger.move(touch.clientY, timeStamp)
    if (!finger.isDragging || rollsInside(event, data.deltaY)) return false
    this.aim = null
    data.deltaY = -data.deltaY
    return true
  }

  private press = (event: KeyboardEvent) => {
    if (event.defaultPrevented || belongsTo(event.target, event.key)) return
    const bar = document.querySelector('header')?.clientHeight ?? 0
    const stride = strideOf(event, window.innerHeight - bar)
    if (stride === null) return
    event.preventDefault()
    if (isLocked()) return
    this.aim = null
    const { lenis } = this
    const goal = Number.isFinite(stride)
      ? lenis.targetScroll - stride
      : scrollAt(stride > 0 ? Number.POSITIVE_INFINITY : 0)
    lenis.scrollTo(goal, { programmatic: false, lerp: SOFTNESS })
  }

  jump(top: number) {
    const { lenis } = this
    const isMoving = lenis.isScrolling === 'smooth'
    const left = lenis.targetScroll - lenis.animatedScroll
    lenis.resize()
    lenis.scrollTo(top, { immediate: true, force: true })
    if (Math.abs(window.scrollY - top) >= 1) {
      window.scrollTo({ top, behavior: 'instant' })
    }
    if (this.aim) this.travel(this.aim)
    else if (isMoving && left !== 0) {
      lenis.scrollTo(top + left, { programmatic: false, lerp: SOFTNESS })
    }
    this.place = readPlace()
  }

  travel(element: HTMLElement) {
    this.aim = element
    this.lenis.resize()
    this.lenis.scrollTo(beginningOf(element), {
      duration: TRAVEL_SECONDS,
      easing: settle,
      onComplete: () => {
        this.aim = null
      },
    })
  }

  private note = () => {
    this.place = readPlace()
    window.clearTimeout(this.resting)
    this.resting = window.setTimeout(this.save, REST_MS)
  }

  /** For the way back inside this page, and for a reload of it. */
  private save = () => {
    const { place } = this
    if (!place) return
    history.replaceState({ ...history.state, climb: place }, '')
    this.leave()
  }

  private leave = () => {
    try {
      sessionStorage.setItem(LEFT_AT, JSON.stringify(this.place))
    } catch {
      console.info('[climb] no session storage, a reload opens on the hero')
    }
  }

  /** The start took the section out of the address. The router gets it back. */
  private readdress = () => {
    const { dataset } = document.documentElement
    const { climbHash } = dataset
    delete dataset.climbHash
    if (climbHash) history.replaceState({ climb: this.place }, '', climbHash)
  }

  /** The page may have another height now. */
  private keep() {
    const size = `${window.innerHeight}x${document.documentElement.scrollHeight}`
    if (size === this.laidFor) return
    this.laidFor = size
    const top = this.place && topFor(this.place)
    if (top !== null && Math.abs(top - window.scrollY) >= 1) this.jump(top)
    else this.lenis.resize()
  }

  private comeBack = ({ state }: PopStateEvent) => {
    const place: Place | undefined = state?.climb
    const target = document.getElementById(
      decodeURIComponent(window.location.hash.slice(1))
    )
    const there = target ? beginningOf(target) : scrollAt(0)
    const top = place ? topFor(place) : there
    this.aim = null
    // The browser has its own idea of the way back. This comes after it.
    requestAnimationFrame(() => this.jump(top ?? there))
  }

  /** Links to a section. The bar has its own way, as it closes the menu too. */
  private follow = (event: MouseEvent) => {
    const { target } = event
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey)
      return
    if (!(target instanceof Element)) return
    const link = target.closest('a[href^="#"]')
    if (!link || link.closest('header')) return
    const id = link.getAttribute('href')?.slice(1) ?? ''
    const section = document.getElementById(id)
    if (!section) return
    event.preventDefault()
    this.save()
    history.pushState(null, '', `#${id}`)
    section.setAttribute('tabindex', '-1')
    section.focus({ preventScroll: true })
    this.travel(section)
  }

  drop() {
    window.clearTimeout(this.resting)
    this.closing.abort()
    this.observer.disconnect()
    this.lenis.destroy()
  }
}

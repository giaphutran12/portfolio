import { clamp } from '@/utils/math'
import type { FieldSize, SwimmerSpot } from './messages'
import { Finger } from './stroke'
import type { Wireframe } from './wireframe'

/** How long the field stays busy after the last touch. */
const RESTLESS_MS = 3600
const LONGEST_STEP_MS = 50
const LONGEST_CLOCK_STEP_MS = 100
const MOST_SCROLL = 90

export interface FieldOptions {
  /** Uses the graphics even where they are slow or only pretended. */
  canForce: boolean
  small: boolean
  seed: number
}

export interface Frame {
  now: number
  elapsedMs: number
  /** The same, but short enough for one step after a hitch. */
  stepMs: number
  /** Nobody touched it for a while. */
  isCalm: boolean
}

/** What lies behind the top of the page. Each way to draw it is a child. */
export abstract class Field {
  abstract readonly name: string
  protected readonly finger = new Finger()
  protected readonly wireframe: Wireframe
  protected size: FieldSize = { width: 1, height: 1, ratio: 1, bar: 0 }
  /** 0 at the top of the page, 1 where only the koi's water is left. */
  protected leaving = 0
  protected clock = 0
  protected touchedAt = Number.NEGATIVE_INFINITY
  private state: 'asleep' | 'awake' | 'lost' = 'asleep'
  private scrolled = 0
  private frame = 0
  private last = 0

  constructor(wireframe: Wireframe) {
    this.wireframe = wireframe
  }

  protected abstract fit(before: FieldSize): void
  protected abstract isTooSoon(frame: Frame): boolean
  protected abstract draw(frame: Frame): void
  protected abstract paint(): void

  resize(size: FieldSize) {
    const before = this.size
    this.size = size
    this.wireframe.resize(size.width, size.height)
    this.fit(before)
    this.paint()
  }

  /** The pointer moved: x, y, x, y, oldest first. */
  trace(places: readonly number[]) {
    this.finger.trace(places, performance.now())
    this.touch()
  }

  /** A tap. */
  drop(_x: number, _y: number) {
    this.touch()
  }

  leave() {
    this.finger.lift()
  }

  scroll(by: number) {
    this.scrolled += by
    this.touch()
  }

  setSwimmers(swimmers: readonly SwimmerSpot[]) {
    if (swimmers.length > 0) this.touch()
  }

  /** Below the top only the water is left, without smoke or lines. */
  setMood(leaving: number, isVisible: boolean) {
    this.leaving = leaving
    if (isVisible) this.wakeUp()
    else this.fallAsleep()
  }

  protected touch() {
    this.touchedAt = performance.now()
  }

  protected takeScroll() {
    const scrolled = clamp(-MOST_SCROLL, this.scrolled, MOST_SCROLL)
    this.scrolled = 0
    return scrolled
  }

  protected giveUp() {
    this.fallAsleep()
    this.state = 'lost'
  }

  private wakeUp() {
    if (this.state !== 'asleep') return
    this.state = 'awake'
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  private fallAsleep() {
    if (this.state !== 'awake') return
    this.state = 'asleep'
    cancelAnimationFrame(this.frame)
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const elapsedMs = now - this.last
    const frame = {
      now,
      elapsedMs,
      stepMs: Math.min(elapsedMs, LONGEST_STEP_MS),
      isCalm: now - this.touchedAt > RESTLESS_MS,
    }
    if (this.isTooSoon(frame)) return
    this.last = now
    this.clock += Math.min(elapsedMs, LONGEST_CLOCK_STEP_MS) / 1000
    this.draw(frame)
  }
}

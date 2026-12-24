import type { Mark } from './brush'
import { Field, type Frame } from './field'
import { type Area, fullScreen, type Program, type Size } from './gl'
import type { Marks } from './hand'
import { LIGHT } from './light'
import type { FieldSize, SwimmerSpot } from './messages'
import { rise } from './numbers'
import { RIBBONS } from './ribbons'
import { Smoke } from './smoke'
import { Strips } from './strips'
import type { Point } from './stroke'
import { STEP, Surface } from './surface'
import { Touches } from './touches'
import { POND_LINES, Wireframe } from './wireframe'

/** Nothing moves: half the frames, and only the ink still drifts. */
const CALM_FRAME_GAP_MS = 30
/** The most steps of one frame. After a hitch the water skips ahead. */
const MOST_STEPS = 8
const STEPS_PER_CURRENT = 2
/** Share of the scroll that reaches lines on the floor of the pond. */
const SCROLL_SHARE = 0.3

/** How long a finger rests before it sends a ring, and between rings. */
const REST_MS = 1500
const REST_GAP_MS = 3400
const REST_STRENGTH = 0.34
const OPENING_MS = 350
const OPENING_STRENGTH = 0.8

/** Shares of the way down between which each part fades. */
const LINES_FADE = [0.02, 0.42] as const
const SMOKE_FADES = [0.2, 0.8] as const
const WATER_CALMS = [0.35, 1] as const
/** How strong the water is behind the rest of the page. */
const BODY_WATER = 0.6
/** The water alone is soft, so it needs few pixels. */
const BODY_RATIO = 0.75

const SLOW_FRAME_MS = 26
const HITCH_MS = 250
const FRAMES_TO_JUDGE = 90
/** What a slow device gives up, one row after the other. */
const LEVELS = [
  { ratio: 1.5, inkRows: 512, isSimple: false },
  { ratio: 1, inkRows: 384, isSimple: false },
  { ratio: 1, inkRows: 192, isSimple: true },
  { ratio: 0.7, inkRows: 128, isSimple: true },
] as const

interface PondOptions {
  seed: number
  isSmall: boolean
  isJudged: boolean
}

/** A phone's address bar comes and goes. That must not empty the pond. */
const isAddressBar = (before: FieldSize, after: FieldSize) =>
  after.width === before.width &&
  Math.abs(after.height / before.height - 1) < 0.2

/** Water with ink in it, and the gold lines on its floor. */
export class Pond extends Field {
  readonly name = 'webgl'
  readonly programs: readonly Program[]
  private gl: WebGL2RenderingContext
  private surface: Surface
  private smoke: Smoke
  private light: Program
  private ribbons: Strips
  private touches = new Touches()
  /** Marks waiting for the next step of the current. */
  private stirs: Mark[] = []
  private inks: Mark[] = []
  private steps = 0
  private owedSeconds = 0
  private hasOpened = false
  private rungAt = Number.NEGATIVE_INFINITY
  private level: number
  private trial: { frames: number; ms: number } | null

  constructor(gl: WebGL2RenderingContext, options: PondOptions) {
    super(new Wireframe(POND_LINES, options.seed))
    this.gl = gl
    this.level = options.isSmall ? 1 : 0
    this.trial = options.isJudged ? { frames: 0, ms: 0 } : null
    this.surface = new Surface(gl, this.area, this.detail.isSimple)
    this.smoke = new Smoke(gl, this.area, this.detail.inkRows)
    this.light = fullScreen(gl, LIGHT)
    this.ribbons = new Strips(gl, RIBBONS)
    this.programs = [
      ...this.surface.programs,
      ...this.smoke.programs,
      this.light,
      this.ribbons.program,
    ]
    gl.canvas.addEventListener('webglcontextlost', () => {
      console.warn('[field] the graphics card went away, the water stops')
      this.giveUp()
    })
  }

  private get area(): Size {
    return [this.size.width, this.size.height]
  }

  private get detail() {
    return LEVELS[this.level] ?? LEVELS[0]
  }

  override drop(x: number, y: number) {
    super.drop(x, y)
    this.ring({ x, y }, 1)
  }

  override setSwimmers(swimmers: readonly SwimmerSpot[]) {
    super.setSwimmers(swimmers)
    this.touches.swim(swimmers, this.size.height)
  }

  override setMood(leaving: number, isVisible: boolean) {
    super.setMood(leaving, isVisible)
    this.sharpen()
    if (!isVisible) this.touches.forgetSwims()
  }

  protected override fit(before: FieldSize) {
    this.sharpen()
    if (!isAddressBar(before, this.size)) this.pour()
  }

  protected override isTooSoon({ isCalm, elapsedMs }: Frame) {
    return isCalm && elapsedMs < CALM_FRAME_GAP_MS
  }

  protected override draw({ now, elapsedMs, stepMs, isCalm }: Frame) {
    const scrolled = this.takeScroll() * SCROLL_SHARE
    if (this.hasLines()) this.wireframe.step(stepMs, null, scrolled)
    if (this.isTimeToOpen()) this.openWithRing()
    if (this.canRingAtRest(now)) this.ringAtRest()
    if (isCalm) this.rest(stepMs)
    else this.flow(elapsedMs)
    this.paint()
    if (!isCalm) this.judge(elapsedMs)
  }

  private hasLines() {
    return this.leaving < LINES_FADE[1]
  }

  private isTimeToOpen() {
    return !this.hasOpened && this.clock * 1000 > OPENING_MS
  }

  private canRingAtRest(now: number) {
    const { at, movedAt } = this.finger
    const hasRungSince = this.rungAt > movedAt
    if (!at || now - movedAt < REST_MS) return false
    return !hasRungSince || now - this.rungAt >= REST_GAP_MS
  }

  private openWithRing() {
    const { width, height } = this.size
    this.hasOpened = true
    this.touches.ring({ x: width * 0.3, y: height * 0.76 }, OPENING_STRENGTH)
    this.touch()
  }

  private ringAtRest() {
    if (this.finger.at) this.ring(this.finger.at, REST_STRENGTH)
    this.touch()
  }

  private ring(at: Point, strength: number) {
    this.touches.ring(at, strength)
    this.rungAt = performance.now()
  }

  /** Still water: the ink drifts, the swell goes by, nothing is simulated. */
  private rest(stepMs: number) {
    this.owedSeconds = 0
    this.smoke.drift(stepMs / 1000, this.clock, this.leaving)
    this.surface.measure(this.clock, 1)
  }

  private flow(elapsedMs: number) {
    const { finger, steps, size } = this
    const taken = this.touches.take(this.takeSteps(elapsedMs), {
      finger,
      firstStep: steps,
      height: size.height,
    })
    for (const marks of taken) this.step(marks)
    this.surface.measure(this.clock, this.owedSeconds / STEP)
  }

  private takeSteps(elapsedMs: number) {
    const owed = Math.min(
      this.owedSeconds + elapsedMs / 1000,
      MOST_STEPS * STEP
    )
    const count = Math.floor(owed / STEP + 1e-3)
    this.owedSeconds = Math.max(0, owed - count * STEP)
    return count
  }

  /** The ink feels the slope of the last frame, so it is measured once. */
  private step({ press, stir, ink }: Marks) {
    this.surface.step(press, this.smoke.current)
    this.stirs.push(...stir)
    this.inks.push(...ink)
    this.steps += 1
    if (this.steps % STEPS_PER_CURRENT === 0) this.moveCurrent()
  }

  private moveCurrent() {
    this.smoke.stir(this.stirs, this.inks)
    this.stirs = []
    this.inks = []
    const seconds = STEP * STEPS_PER_CURRENT
    this.smoke.step(seconds, this.clock, this.surface.look, this.leaving)
  }

  protected override paint() {
    const { leaving, light, ribbons, surface, wireframe } = this
    const { width, height } = this.gl.canvas
    const canvas: Area = { frame: null, width, height }
    const { look } = surface
    const scene = {
      surface: look,
      ink: this.smoke.ink,
      size: this.area,
      bar: this.size.bar,
    }
    const water = 1 - (1 - BODY_WATER) * rise(...WATER_CALMS, leaving)
    const smoke = 1 - rise(...SMOKE_FADES, leaving)
    const strength = 1 - rise(...LINES_FADE, leaving)
    const cells = [look.width, look.height]
    light.fill({ ...scene, cells, water, smoke }, canvas)
    if (strength <= 0) return
    const ratio = width / this.size.width
    ribbons.draw({ ...scene, ratio, strength }, wireframe.vertices, canvas)
  }

  private sharpen() {
    const { gl, size, detail } = this
    const most = this.hasLines() ? detail.ratio : BODY_RATIO
    const ratio = Math.min(size.ratio, detail.ratio, most)
    const width = Math.round(size.width * ratio)
    const height = Math.round(size.height * ratio)
    if (gl.canvas.width === width && gl.canvas.height === height) return
    gl.canvas.width = width
    gl.canvas.height = height
  }

  /** Fills the pond anew, for this size and what the device can carry. */
  private pour() {
    this.surface.refill(this.area, this.detail.isSimple)
    this.smoke.refill(this.area, this.detail.inkRows)
    this.surface.measure(this.clock, 1)
  }

  /** Gives up sharpness, then detail, on a device that cannot keep up. */
  private judge(elapsedMs: number) {
    const trial = this.trial
    if (!trial || elapsedMs > HITCH_MS) return
    trial.frames += 1
    trial.ms += elapsedMs
    if (trial.frames < FRAMES_TO_JUDGE) return
    const mean = trial.ms / trial.frames
    const isSlow = mean > SLOW_FRAME_MS && this.level < LEVELS.length - 1
    if (isSlow) this.loseDetail()
    this.trial = isSlow ? { frames: 0, ms: 0 } : null
    const change = isSlow ? 'now' : 'stays at'
    console.info(
      `[field] ${mean.toFixed(1)} ms a frame, detail ${change} level ${this.level}`
    )
  }

  private loseDetail() {
    this.level += 1
    this.sharpen()
    this.pour()
  }
}

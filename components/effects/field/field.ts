import { Brush, type Mark } from './brush'
import { dropMark, KOI, type Marks, wakeOf } from './hand'
import { Light } from './light'
import type { FieldSize, SwimmerSpot } from './messages'
import { paintPlain, SOFTWARE_DRAWING } from './plain'
import { Ribbons } from './ribbons'
import { Smoke } from './smoke'
import { bestOf, isFastEnough, timeGraphics, whenReady } from './speed-test'
import { Finger, type Piece, type Point, shareOut } from './stroke'
import { STEP, Surface } from './surface'
import { type Body, POND, Wireframe } from './wireframe'

const PLAIN_FRAME_GAP = 28
/** Nothing moves: half the frames, and only the ink still drifts. */
const CALM_FRAME_GAP = 30
/** How long the water stays busy after the last touch. */
const RESTLESS_MS = 3600
const SLOW_FRAME_MS = 26
const FRAMES_TO_JUDGE = 90
/** The most steps of one frame. After a hitch the water skips ahead. */
const MOST_STEPS = 8
const STEPS_PER_CURRENT = 2
/** Milliseconds a finger rests before it sends a ring, and between rings. */
const REST_MS = 1500
const REST_GAP_MS = 3400
const OPENING_MS = 350
/** A jump this far without a report between is a new touch, not a stroke. */
const JUMP_PIXELS = 420
const JUMP_MS = 140
/** Share of the way down at which the last gold line has faded. */
const LINES_GONE = 0.42
/** The water alone is soft, so it needs few pixels. */
const BODY_RATIO = 0.75
/** How strong the water is behind the rest of the page. */
const BODY_WATER = 0.6
/** Koi send where they swam times this. */
const SWIMMER_STRETCH = 2.6

/** What a slow device gives up, one row after the other. */
const LEVELS = [
  { ratio: 2, ink: 512, isSimple: false },
  { ratio: 1, ink: 384, isSimple: false },
  { ratio: 1, ink: 192, isSimple: true },
  { ratio: 0.7, ink: 128, isSimple: true },
] as const

/** A bit of the way a koi swam, and how fast it went. */
interface Swum {
  piece: Piece
  speed: number
}

interface Ring {
  x: number
  y: number
  age: number
  strength: number
}

const between = (from: number, to: number, value: number) => {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return share * share * (3 - 2 * share)
}

interface Pond {
  name: 'webgl'
  gl: WebGL2RenderingContext
  brush: Brush
  surface: Surface
  smoke: Smoke
  light: Light
  ribbons: Ribbons
}

type Renderer =
  | { name: 'plain'; context: OffscreenCanvasRenderingContext2D }
  | Pond

async function getHardwareGl(canvas: OffscreenCanvas, canForce: boolean) {
  const options: WebGLContextAttributes = {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: !canForce,
  }
  if (!canForce) {
    const probe = new OffscreenCanvas(1, 1).getContext('webgl2', options)
    if (!probe?.getExtension('EXT_color_buffer_float')) return null
    const milliseconds = await bestOf(() => timeGraphics(probe))
    probe.getExtension('WEBGL_lose_context')?.loseContext()
    console.info(`[field] graphics test took ${milliseconds.toFixed(1)} ms`)
    if (!isFastEnough(milliseconds)) return null
  }
  const gl = canvas.getContext('webgl2', options)
  return gl?.getExtension('EXT_color_buffer_float') ? gl : null
}

async function pickRenderer(
  canvas: OffscreenCanvas,
  canForce: boolean
): Promise<Renderer | null> {
  const gl = await getHardwareGl(canvas, canForce)
  if (gl) {
    const began = performance.now()
    const brush = new Brush(gl)
    const pond: Pond = {
      name: 'webgl',
      gl,
      brush,
      surface: new Surface(gl, brush),
      smoke: new Smoke(gl, brush),
      light: new Light(gl),
      ribbons: new Ribbons(gl),
    }
    await whenReady([
      ...Object.values(brush.programs),
      ...pond.surface.programs,
      ...pond.smoke.programs,
      pond.light.program,
      pond.ribbons.program,
    ])
    const took = (performance.now() - began).toFixed(0)
    console.info(`[field] the water was ready after ${took} ms`)
    return pond
  }
  const context = canvas.getContext('2d', SOFTWARE_DRAWING)
  return context ? { name: 'plain', context } : null
}

/** The pond behind the top of the page. Lives in the worker. */
export class Field {
  readonly name: string
  private wireframe: Wireframe
  private renderer: Renderer
  private size: FieldSize = { width: 1, height: 1, ratio: 1, bar: 0 }
  private finger = new Finger()
  private rings: Ring[] = []
  judged: { frames: number; ms: number } | null = null
  private bodies: readonly Body[] = []
  private swum: Swum[] = []
  private scrolled = 0
  /** 0 at the top of the page, 1 where only the koi's water is left. */
  private leaving = 0
  private frame = 0
  private last = 0
  private clock = 0
  private owed = 0
  private steps = 0
  /** Marks waiting for the next step of the current. */
  private stirs: Marks['stir'] = []
  private inks: Marks['ink'] = []
  private touchedAt = Number.NEGATIVE_INFINITY
  private movedAt = Number.NEGATIVE_INFINITY
  private rungAt = Number.NEGATIVE_INFINITY
  private hasOpened = false
  private level = 0
  private isLost = false
  private isVisible = true

  private constructor(renderer: Renderer, small: boolean, canForce: boolean) {
    this.renderer = renderer
    this.name = renderer.name
    this.wireframe = new Wireframe(renderer.name === 'webgl' ? POND : undefined)
    if (small) this.level = 1
    if (!canForce) this.judged = { frames: 0, ms: 0 }
    if (renderer.name === 'webgl') {
      renderer.gl.canvas.addEventListener('webglcontextlost', () => {
        console.warn('[field] the graphics card went away, the water stops')
        this.isLost = true
        this.stop()
      })
    }
  }

  static async on(
    canvas: OffscreenCanvas,
    { canForce, small }: { canForce: boolean; small: boolean }
  ): Promise<Field | null> {
    const renderer = await pickRenderer(canvas, canForce)
    return renderer && new Field(renderer, small, canForce)
  }

  resize(size: FieldSize) {
    const before = this.size
    this.size = size
    const { renderer } = this
    this.wireframe.resize(size.width, size.height)
    if (renderer.name === 'plain') {
      const { context } = renderer
      context.canvas.width = Math.round(size.width * size.ratio)
      context.canvas.height = Math.round(size.height * size.ratio)
      context.setTransform(size.ratio, 0, 0, size.ratio, 0, 0)
    } else {
      // A phone's address bar comes and goes. That must not empty the pond.
      const isSmallChange =
        renderer.surface.look !== null &&
        size.width === before.width &&
        Math.abs(size.height / before.height - 1) < 0.2
      this.setSharpness()
      if (!isSmallChange) this.pour()
    }
    this.paint()
  }

  /** The pointer moved: x, y, x, y, oldest first. */
  trace(places: readonly number[]) {
    const now = performance.now()
    const { finger } = this
    for (let i = 0; i + 1 < places.length; i += 2) {
      const to = { x: places[i] ?? 0, y: places[i + 1] ?? 0 }
      const { at } = finger
      const isJump =
        at &&
        now - this.movedAt > JUMP_MS &&
        Math.hypot(to.x - at.x, to.y - at.y) > JUMP_PIXELS
      if (isJump) finger.lift()
      finger.moveTo(to)
    }
    this.movedAt = now
    this.rungAt = now
    this.wake()
  }

  /** A tap: one drop. */
  drop(x: number, y: number) {
    this.rings.push({ x, y, age: 0, strength: 1 })
    this.rungAt = performance.now()
    this.wake()
  }

  leave() {
    this.finger.lift()
  }

  scroll(by: number) {
    this.scrolled += by
    this.wake()
  }

  setBodies(bodies: readonly Body[]) {
    this.bodies = bodies
  }

  /** Koi make the same wakes as a finger, only smaller. */
  setSwimmers(swimmers: readonly SwimmerSpot[]) {
    for (const { x, y, vx, vy } of swimmers) {
      if (y < -60 || y > this.size.height + 60) continue
      const from: Point = {
        x: x - vx / SWIMMER_STRETCH,
        y: y - vy / SWIMMER_STRETCH,
      }
      const speed = Math.hypot(x - from.x, y - from.y) * 60
      this.swum.push({ piece: { from, to: { x, y } }, speed })
    }
    if (swimmers.length > 0) this.wake()
  }

  /** Below the top only the water is left, without smoke or lines. */
  setMood(leaving: number, isVisible: boolean) {
    this.leaving = leaving
    this.isVisible = isVisible
    this.setSharpness(false)
    if (isVisible) this.start()
    else this.stop()
  }

  private wake() {
    this.touchedAt = performance.now()
    if (this.isVisible) this.start()
  }

  private start() {
    if (this.frame || this.isLost) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  private stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.swum = []
  }

  private setSharpness(isForced = true) {
    const { renderer, size } = this
    if (renderer.name !== 'webgl') return
    const most = LEVELS[this.level]?.ratio ?? 1
    const sharpest = this.leaving < LINES_GONE ? 2 : BODY_RATIO
    const ratio = Math.min(size.ratio, most, sharpest)
    const width = Math.round(size.width * ratio)
    if (renderer.gl.canvas.width === width && !isForced) return
    renderer.gl.canvas.width = width
    renderer.gl.canvas.height = Math.round(size.height * ratio)
  }

  /** Fills the pond anew, for this size and what the device can carry. */
  private pour() {
    const { renderer, size } = this
    const level = LEVELS[this.level]
    if (renderer.name !== 'webgl' || !level) return
    const { width, height } = size
    renderer.surface.resize(width, height, level.isSimple)
    renderer.smoke.resize(width, height, level.ink)
    if (renderer.smoke.current) renderer.surface.measure(this.clock, 1)
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const elapsed = now - this.last
    const isPlain = this.renderer.name === 'plain'
    const isCalm = now - this.touchedAt > RESTLESS_MS
    if (isPlain && elapsed < PLAIN_FRAME_GAP) return
    if (!isPlain && isCalm && elapsed < CALM_FRAME_GAP) return
    this.last = now
    this.clock += Math.min(elapsed, 100) / 1000

    if (isPlain || this.leaving < LINES_GONE) {
      this.wireframe.step(
        Math.min(elapsed, 50),
        isPlain ? this.plainPushers() : [],
        this.bodies,
        Math.max(-90, Math.min(90, this.scrolled)) * (isPlain ? 1 : 0.3)
      )
    }
    this.scrolled = 0
    if (this.renderer.name === 'webgl') {
      this.ring(now)
      if (isCalm) this.rest(this.renderer, elapsed)
      else this.flow(this.renderer, elapsed)
    }
    this.paint()
    if (!isCalm) this.judge(elapsed)
  }

  /** Without graphics the finger pushes the lines themselves, as cloth. */
  private plainPushers() {
    const { finger } = this
    const path = finger.take(1 / 60)
    const from = path[0]?.from
    if (!finger.at) return []
    const vx = from ? finger.at.x - from.x : 0
    const vy = from ? finger.at.y - from.y : 0
    const isFresh = performance.now() - this.touchedAt < 1200
    return [{ ...finger.at, vx, vy, strength: isFresh ? 1 : 0.35 }]
  }

  /** One soft drop opens the pond, and a resting finger rings now and then. */
  private ring(now: number) {
    const { width, height } = this.size
    if (!this.hasOpened && this.clock * 1000 > OPENING_MS) {
      this.hasOpened = true
      this.rings.push({
        x: width * 0.3,
        y: height * 0.76,
        age: 0,
        strength: 0.8,
      })
      this.wake()
    }
    const { at } = this.finger
    if (!at || now - this.movedAt < REST_MS) return
    if (now - this.rungAt < REST_GAP_MS && this.rungAt > this.movedAt) return
    this.rungAt = now
    this.rings.push({ ...at, age: 0, strength: 0.34 })
    this.wake()
  }

  /** Still water: the ink drifts, the swell goes by, nothing is simulated. */
  private rest({ surface, smoke }: Pond, elapsed: number) {
    this.owed = 0
    smoke.drift(Math.min(elapsed, 50) / 1000, this.clock, this.leaving)
    surface.measure(this.clock, 1)
  }

  private flow({ surface, smoke }: Pond, elapsed: number) {
    this.owed = Math.min(this.owed + elapsed / 1000, MOST_STEPS * STEP)
    const count = Math.floor(this.owed / STEP + 1e-3)
    this.owed = Math.max(0, this.owed - count * STEP)
    if (count > 0) {
      const { finger } = this
      const { height } = this.size
      const path = shareOut(finger.take(count * STEP), count)
      const swum = this.swum.map(({ piece, speed }) => ({
        speed,
        runs: shareOut([piece], count),
      }))
      this.swum = []
      for (let i = 0; i < count; i++) {
        const clock = this.steps * STEP
        const wakes = [
          wakeOf(path[i] ?? [], { speed: finger.speed, clock, height }),
          ...swum.map(({ runs, speed }) =>
            wakeOf(runs[i] ?? [], { speed, clock, height, touch: KOI })
          ),
        ]
        this.stirs.push(...wakes.flatMap(({ stir }) => stir))
        this.inks.push(...wakes.flatMap(({ ink }) => ink))
        const press = wakes.flatMap(({ press }) => press)
        this.step(surface, smoke, [...press, ...this.takeRings()])
      }
    }
    surface.measure(this.clock, this.owed / STEP)
  }

  /** The ink feels the slope of the last frame, so it is measured once. */
  private step(surface: Surface, smoke: Smoke, press: readonly Mark[]) {
    if (!smoke.current) return
    surface.step(press, smoke.current)
    this.steps += 1
    if (this.steps % STEPS_PER_CURRENT !== 0) return
    smoke.stir(this.stirs, this.inks)
    this.stirs = []
    this.inks = []
    if (!surface.look) return
    const seconds = STEP * STEPS_PER_CURRENT
    smoke.step(seconds, this.clock, surface.look, this.leaving)
  }

  private takeRings(): Mark[] {
    const marks = this.rings.map(({ x, y, age, strength }) =>
      dropMark({ x, y }, age, strength)
    )
    for (const ring of this.rings) ring.age += STEP
    this.rings = this.rings.filter(({ age }) => age < 0.7)
    return marks
  }

  private paint() {
    const { renderer, wireframe, size, leaving } = this
    if (renderer.name === 'plain') {
      paintPlain(renderer.context, wireframe)
      return
    }
    const { gl, light, ribbons } = renderer
    const { look: surface } = renderer.surface
    const { ink } = renderer.smoke
    if (!(surface && ink)) return
    const view: [number, number] = [size.width, size.height]
    const { bar } = size
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    light.paint({
      surface,
      ink,
      size: view,
      bar,
      water: 1 - (1 - BODY_WATER) * between(0.35, 1, leaving),
      smoke: 1 - between(0.2, 0.8, leaving),
    })
    const strength = 1 - between(0.02, LINES_GONE, leaving)
    if (strength <= 0) return
    const ratio = gl.canvas.width / size.width
    ribbons.paint(wireframe, { surface, ink, size: view, ratio, bar, strength })
  }

  /** Gives up sharpness, then detail, on a device that cannot keep up. */
  private judge(elapsed: number) {
    const { judged, renderer } = this
    if (!judged || renderer.name !== 'webgl' || elapsed > 250) return
    judged.frames += 1
    judged.ms += elapsed
    if (judged.frames < FRAMES_TO_JUDGE) return

    const mean = judged.ms / judged.frames
    const isSlow = mean > SLOW_FRAME_MS && this.level < LEVELS.length - 1
    this.judged = isSlow ? { frames: 0, ms: 0 } : null
    const took = `${mean.toFixed(1)} ms a frame`
    if (!isSlow) {
      console.info(`[field] ${took}, detail stays at level ${this.level}`)
      return
    }
    this.level += 1
    console.info(`[field] ${took}, detail now level ${this.level}`)
    this.setSharpness()
    this.pour()
  }
}

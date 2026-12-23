import type { FieldSize, SwimmerSpot } from './messages'
import { paintPlain, SOFTWARE_DRAWING } from './plain'
import { Ribbons } from './ribbons'
import { Smoke } from './smoke'
import { isFastEnough, timeGraphics } from './speed-test'
import { type Body, type Pusher, Wireframe } from './wireframe'

const OPENING_MS = 2400
const PLAIN_FRAME_GAP = 28
const SLOW_FRAME_MS = 26
const FRAMES_TO_JUDGE = 90
const CELLS = 144
const LEAST_DETAIL = 128
const SWIMMER_STRENGTH = 0.42

const PLUMES = [
  [0, 0.00021],
  [2.4, 0.00016],
  [4.4, 0.00019],
] as const

interface Point {
  x: number
  y: number
}

const between = (from: number, to: number, value: number) => {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return share * share * (3 - 2 * share)
}

type Renderer =
  | { name: 'plain'; context: OffscreenCanvasRenderingContext2D }
  | {
      name: 'webgl'
      gl: WebGL2RenderingContext
      ribbons: Ribbons
      smoke: Smoke | null
    }

function getHardwareGl(canvas: OffscreenCanvas, canForce: boolean) {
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
    const milliseconds = timeGraphics(probe)
    probe.getExtension('WEBGL_lose_context')?.loseContext()
    console.info(`[field] graphics test took ${milliseconds.toFixed(1)} ms`)
    if (!isFastEnough(milliseconds)) return null
  }
  return canvas.getContext('webgl2', options)
}

function pickRenderer(
  canvas: OffscreenCanvas,
  canForce: boolean
): Renderer | null {
  const gl = getHardwareGl(canvas, canForce)
  if (gl) {
    gl.getExtension('EXT_color_buffer_float')
    gl.getExtension('EXT_color_buffer_half_float')
    return { name: 'webgl', gl, ribbons: new Ribbons(gl), smoke: null }
  }
  const context = canvas.getContext('2d', SOFTWARE_DRAWING)
  return context ? { name: 'plain', context } : null
}
/** Smoke and wireframe together. Lives in the worker. */
export class Field {
  readonly name: string
  private wireframe = new Wireframe()
  private renderer: Renderer
  private size: FieldSize = { width: 1, height: 1, ratio: 1 }
  pointer: Point | null = null
  trail: Point | null = null
  judged: { frames: number; ms: number } | null = null
  private bodies: readonly Body[] = []
  private swimmers: readonly SwimmerSpot[] = []
  private hasSmoke = true
  private scrolled = 0
  /** 0 at the top of the page, 1 where only water is left. */
  private leaving = 0
  private frame = 0
  private last = 0
  private age = 0
  private touchedAt = Number.NEGATIVE_INFINITY
  private detail: number

  private constructor(renderer: Renderer, detail: number, canForce: boolean) {
    this.renderer = renderer
    this.name = renderer.name
    this.detail = detail
    if (!canForce) this.judged = { frames: 0, ms: 0 }
  }

  static on(
    canvas: OffscreenCanvas,
    { canForce, small }: { canForce: boolean; small: boolean }
  ): Field | null {
    const renderer = pickRenderer(canvas, canForce)
    return renderer && new Field(renderer, small ? 256 : 512, canForce)
  }

  resize(size: FieldSize) {
    const { renderer } = this
    const { canvas } =
      renderer.name === 'webgl' ? renderer.gl : renderer.context
    this.size = size
    canvas.width = Math.round(size.width * size.ratio)
    canvas.height = Math.round(size.height * size.ratio)
    this.wireframe.resize(size.width, size.height)
    if (renderer.name === 'webgl') this.lightSmoke()
    else renderer.context.setTransform(size.ratio, 0, 0, size.ratio, 0, 0)
    this.paint()
  }

  point(x: number, y: number) {
    this.pointer = { x, y }
    this.trail ??= { x, y }
    this.wake()
  }

  leave() {
    this.pointer = null
    this.trail = null
  }

  scroll(by: number) {
    this.scrolled += by
    this.wake()
  }

  setBodies(bodies: readonly Body[]) {
    this.bodies = bodies
  }

  /** Fish part the lines as they pass. */
  setSwimmers(swimmers: readonly SwimmerSpot[]) {
    this.swimmers = swimmers
    this.wake()
  }

  /** Below the top there is no smoke and no wireframe, and no work for them. */
  setMood(leaving: number, isVisible: boolean) {
    this.leaving = leaving
    if (!isVisible || leaving >= 1) this.stop()
    else this.start()
  }

  private wake() {
    this.touchedAt = performance.now()
    if (this.leaving < 1) this.start()
  }

  private start() {
    if (this.frame) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  private stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private lightSmoke() {
    const { renderer, size } = this
    if (renderer.name !== 'webgl') return
    renderer.smoke?.drop()
    renderer.smoke = new Smoke(renderer.gl, {
      aspect: size.width / size.height,
      detail: this.detail,
    })
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const elapsed = now - this.last
    if (this.renderer.name === 'plain' && elapsed < PLAIN_FRAME_GAP) return
    this.last = now
    this.age += Math.min(elapsed, 100)

    const pushers = this.gatherPushers(now)
    this.wireframe.step(
      Math.min(elapsed, 50),
      pushers,
      this.bodies,
      Math.max(-90, Math.min(90, this.scrolled))
    )
    this.scrolled = 0
    if (this.renderer.name === 'webgl' && this.hasSmoke) {
      this.renderer.smoke?.step(elapsed, this.leaving)
    }
    this.paint()
    this.judge(elapsed)
  }

  /** The visitor's pointer, plus an unseen one that opens the show. */
  private gatherPushers(now: number): Pusher[] {
    const { pointer, trail, size } = this
    const pushers: Pusher[] = this.swimmers.map((swimmer) => ({
      ...swimmer,
      strength: SWIMMER_STRENGTH,
    }))
    this.swimmers = []

    if (pointer && trail) {
      const vx = pointer.x - trail.x
      const vy = pointer.y - trail.y
      const isFresh = now - this.touchedAt < 1200
      const strength = isFresh ? 1 : 0.35
      pushers.push({ ...pointer, vx, vy, strength })
      this.puff(trail, pointer, 1)
      this.trail = { ...pointer }
    }

    const opening = this.age / OPENING_MS
    if (opening < 1) {
      const at = (share: number): Point => ({
        x: size.width * (-0.12 + 1.24 * share),
        y: size.height * (0.62 - 0.34 * Math.sin(share * Math.PI * 1.35)),
      })
      const eased = opening * opening * (3 - 2 * opening)
      const from = at(Math.max(0, eased - 0.025))
      const to = at(eased)
      pushers.push({
        ...to,
        vx: to.x - from.x,
        vy: to.y - from.y,
        strength: 0.8,
      })
      this.puff(from, to, 1.15)
    } else {
      this.breathe(now)
    }
    return pushers
  }

  /** At rest, slow plumes rise and keep the air alive. */
  private breathe(now: number) {
    if (this.renderer.name !== 'webgl' || !this.hasSmoke) return
    for (const [seed, speed] of PLUMES) {
      const turn = now * speed + seed
      const x = 0.5 + 0.48 * Math.sin(turn * 1.7 + seed)
      const low = 1 - 0.75 * this.leaving
      const y = (0.2 + 0.16 * Math.cos(turn * 2.3)) * low
      this.renderer.smoke?.add({
        fromX: x,
        fromY: y,
        toX: x,
        toY: y,
        vx: (5 + 9 * this.leaving) * Math.cos(turn * 5.1),
        vy: (5 + 3 * Math.sin(turn * 3.7)) * (1 - this.leaving),
        smoke: 0.05 + 0.05 * this.leaving,
        heat: 0.01 * (1 - this.leaving),
        radius: 0.011,
      })
    }
  }

  private puff(from: Point, to: Point, amount: number) {
    if (
      this.renderer.name !== 'webgl' ||
      !this.renderer.smoke ||
      !this.hasSmoke
    ) {
      return
    }
    const { width, height } = this.size
    const dx = to.x - from.x
    const dy = to.y - from.y
    const pace = Math.min(Math.hypot(dx, dy), 160)
    if (pace < 0.4 && amount >= 1) return
    const cells = (CELLS / height) * 60 * 0.55
    const strong = Math.min(1, pace / 36)
    this.renderer.smoke.add({
      fromX: from.x / width,
      fromY: 1 - from.y / height,
      toX: to.x / width,
      toY: 1 - to.y / height,
      vx: dx * cells * Math.min(amount, 1),
      vy: -dy * cells * Math.min(amount, 1),
      smoke: (0.1 + 0.42 * strong) * amount,
      heat: 0.55 * strong * amount,
      radius: 0.0011 + 0.0021 * strong,
    })
  }

  private paint() {
    const { renderer, wireframe, size } = this
    if (renderer.name === 'plain') {
      paintPlain(renderer.context, wireframe)
      return
    }
    const { gl, ribbons, smoke } = renderer
    if (!smoke) return
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const { leaving } = this
    smoke.paint({
      mist: between(0.05, 0.6, leaving),
      fade: 1 - between(0.6, 1, leaving),
    })
    const lines = 1 - between(0.02, 0.42, leaving)
    if (lines > 0) ribbons.paint(wireframe, smoke.dye.read, size, lines)
    gl.disable(gl.BLEND)
  }

  /** Drops detail once or twice on a device that cannot keep up. */
  private judge(elapsed: number) {
    const { judged, renderer } = this
    if (!judged || renderer.name !== 'webgl' || elapsed > 250) return
    judged.frames += 1
    judged.ms += elapsed
    if (judged.frames < FRAMES_TO_JUDGE) return

    const isSlow = judged.ms / judged.frames > SLOW_FRAME_MS
    this.judged = isSlow && this.hasSmoke ? { frames: 0, ms: 0 } : null
    if (isSlow && this.detail <= LEAST_DETAIL) {
      this.hasSmoke = false
      console.info('[field] slow device, smoke switched off')
      this.lightSmoke()
    } else if (isSlow) {
      this.detail /= 2
      console.info(`[field] slow device, smoke detail now ${this.detail}`)
      this.lightSmoke()
    }
  }
}

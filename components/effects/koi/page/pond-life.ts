import type { SwimmerSpot } from '@/components/effects/field/messages'
import { isOnlyWater } from '@/components/effects/field/place'
import { SWIMMERS_EVENT } from '@/components/effects/field/signal'
import type { DragonRig } from '@/components/effects/koi/falling/fall-scene'
import { sharpnessOf } from '@/components/effects/koi/page-parts/screen-pixels'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, mix } from '@/components/effects/koi/shared/numbers'
import { type Band, Pond } from '@/components/effects/koi/water/pond'
import { ClimbingWorld } from '@/components/effects/koi/world/climbing-world'
import { World } from '@/components/effects/koi/world/world'
import { isClimbing, journey } from '@/lib/climb'
import { Judge } from './frame-rate-judge'
import { layRiver, layRoom, openFalls } from './page-layout'
import { calmBoxes, PagePieces } from './page-pieces'
import { fallViewOf, riverStrengthOf } from './river-view'
import { bodiesOf, dripsOf, StirredWater, swimmersOf } from './stirred-water'
import { readWindow, type WindowNow } from './window-now'

const SMALL_SCREEN = 800
/** Share of the window that the canvas is taller at either end. */
const MARGIN = 0.14
const MOST_TICKS = 4
/** Share of the loose ink that stays off the words over the page. */
const TIDY = 0.85

const tallFor = (height: number) => Math.round(height * (1 + MARGIN * 2))

/** Gives the canvas its size before anything is drawn on it. */
export function sizeCanvas(canvas: HTMLCanvasElement) {
  const { height, pixelRatio } = readWindow()
  const tall = tallFor(height)
  const sharpness = sharpnessOf(pixelRatio)
  canvas.style.height = `${tall}px`
  canvas.width = Math.round(canvas.clientWidth * sharpness)
  canvas.height = Math.round(tall * sharpness)
}

/** Joins the world to the page: where things are, what is wet, what is seen. */
export class PondLife {
  readonly world: World
  readonly pond: Pond
  private readonly canvas: HTMLCanvasElement
  private readonly pieces: PagePieces
  private readonly stirred = new StirredWater()
  private readonly judge: Judge
  /** The hero is at the bottom, and the reader comes to the fall from below. */
  private readonly climbs = isClimbing()
  /** With water from the very top there is a little river there already. */
  private readonly leastRiver = isOnlyWater() ? 0.24 : 0
  private readonly isSmall = window.innerWidth < SMALL_SCREEN
  private sharpness = sharpnessOf(window.devicePixelRatio)
  private screen = { width: 1, height: 1 }
  /** The page as it was laid last, to tell whether it changed. */
  private laidFor = ''
  private pointer: { x: number; y: number; atMs: number } | null = null
  private nextFrame = 0
  private lastMs = 0
  private owedSeconds = 0
  private lastScroll = 0
  private lastWaterTop = 0
  /** How far the window moved through the water in the last tick. */
  private movedPx = 0

  constructor(
    canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    { beast, onGiveUp }: { beast: DragonRig; onGiveUp: () => void }
  ) {
    this.canvas = canvas
    const { height, scrollY: top } = readWindow()
    const Story = this.climbs ? ClimbingWorld : World
    this.world = new Story(
      { width: canvas.clientWidth, height, top },
      {
        splash: (...spot) => this.pond.water.splash(...spot),
        ring: (...spot) => this.stirred.ring(...spot),
        streak: (...spot) => this.pond.water.streak(...spot),
      },
      { seed: 4, most: this.isSmall ? 1 : 3, beast }
    )
    this.pond = new Pond(gl, this.world.river)
    this.pieces = new PagePieces(gl)
    this.judge = new Judge((step, mean) => this.ease(step, mean, onGiveUp))
  }

  /**
   * Lays everything on the page, one thing after the other with time for the
   * page in between. The first picture may be drawn after it.
   */
  async open(breathe: () => Promise<void>) {
    openFalls(true)
    await breathe()
    for (const _ of this.lay()) await breathe()
    this.world.start(window.scrollY)
    this.lastScroll = window.scrollY
  }

  /** Draws one picture that nobody sees, so the card knows all of it. */
  rehearse() {
    const { x, y } = this.world.mainAnimal.nose
    this.pond.record([this.world.mainAnimal.animalBody], true, [
      { x, y, size: 9, seed: 0, kind: 'pearl' },
    ])
    this.draw(readWindow(), 1)
  }

  private *lay(): Generator<void> {
    const { world, pieces } = this
    this.fitToWindow()
    yield
    layRiver(world, this.screen)
    yield
    yield* pieces.find()
    yield
    yield* layRoom(world, pieces.words, this.screen.width)
    this.laidFor = this.layoutNow()
  }

  private fitToWindow() {
    const width = this.canvas.clientWidth
    const height = window.innerHeight
    const tall = tallFor(height)
    this.screen = { width, height }
    Object.assign(this.world.view, this.screen)
    this.pond.resize({ width, height: tall, ratio: this.sharpness })
    this.canvas.style.height = `${tall}px`
  }

  private layoutNow() {
    const { height, pageHeight } = readWindow()
    return `${this.canvas.clientWidth}x${height}x${pageHeight}`
  }

  private layAgain() {
    for (const _ of this.lay());
  }

  /** The page may have changed. Lays it again only if it really did. */
  refit() {
    if (this.layoutNow() !== this.laidFor) this.layAgain()
  }

  start() {
    if (this.nextFrame) return
    this.lastMs = performance.now()
    this.nextFrame = requestAnimationFrame(this.frame)
  }

  stop() {
    cancelAnimationFrame(this.nextFrame)
    this.nextFrame = 0
  }

  /** From a spot in the window to one in the water. */
  private inWater(x: number, y: number) {
    return { x, y: y + this.world.view.top }
  }

  point(x: number, y: number, nowMs: number) {
    const { world, pointer } = this
    const spot = this.inWater(x, y)
    if (pointer) {
      const seconds = Math.max(8, nowMs - pointer.atMs) / 1000
      const speed = Math.hypot(x - pointer.x, y - pointer.y) / seconds
      world.rush = { ...spot, speed: Math.min(speed, 4000) }
    }
    this.pointer = { x, y, atMs: nowMs }
    world.gaze = spot
  }

  leave() {
    this.pointer = null
    this.world.rush = null
    this.world.gaze = null
  }

  feed(clientX: number, clientY: number) {
    const { x, y } = this.inWater(clientX, clientY)
    this.world.feed(x, y)
  }

  drop() {
    this.stop()
    this.pieces.drop()
    this.pond.drop()
    openFalls(false)
  }

  private frame = (nowMs: number) => {
    this.nextFrame = requestAnimationFrame(this.frame)
    const beganMs = performance.now()
    const elapsedMs = Math.max(0, nowMs - this.lastMs)
    this.lastMs = nowMs
    const now = readWindow()
    this.catchUp(elapsedMs / 1000, now)
    this.draw(now, clamp(this.owedSeconds / TICK))
    this.tellTheLines(elapsedMs / 1000)
    this.judge.note(elapsedMs, performance.now() - beganMs, this.world)
  }

  /** Lives through the ticks since the last frame, spread over the scroll. */
  private catchUp(seconds: number, now: WindowNow) {
    this.owedSeconds = Math.min(this.owedSeconds + seconds, TICK * MOST_TICKS)
    const ticks = Math.floor(this.owedSeconds / TICK + 1e-6)
    if (ticks === 0) return
    for (let i = 1; i <= ticks; i++) {
      this.world.tick(mix(this.lastScroll, now.scrollY, i / ticks))
      this.stir(this.waterTop(now), i === 1)
    }
    this.lastScroll = now.scrollY
    this.owedSeconds -= ticks * TICK
  }

  private stir(top: number, isFirstOfFrame: boolean) {
    const { world, pond, stirred } = this
    const { width, height } = pond.size
    const hasJumped = world.takeJump()
    this.movedPx = hasJumped ? 0 : world.scrolledPx
    pond.water.step(TICK, { size: [width, height], top }, world.carried)
    pond.record(bodiesOf(world), hasJumped, world.food)
    pond.stir(stirred.pushes(world), dripsOf(world), {
      top,
      shift: isFirstOfFrame ? top - this.lastWaterTop : 0,
      current: world.activity === 'swim' ? world.river.speedAt(top) * 0.5 : 0,
    })
    if (isFirstOfFrame) this.lastWaterTop = top
    stirred.age()
  }

  private canvasTop({ scrollY, pageHeight }: WindowNow) {
    const most = Math.max(0, pageHeight - this.pond.size.height)
    return Math.round(clamp(scrollY - this.screen.height * MARGIN, 0, most))
  }

  /** The page runs on while the fall holds still. The water does not. */
  private waterTop(now: WindowNow) {
    return this.canvasTop(now) - now.scrollY + this.world.view.top
  }

  /** Reads the whole page first, then writes: else it is laid out twice. */
  private draw(now: WindowNow, share: number) {
    const { pond, pieces, world, screen, climbs, lastMs: nowMs } = this
    const canvasTop = this.canvasTop(now)
    const top = this.waterTop(now)
    const wet = this.stirred
      .wetBoxes(world, nowMs)
      .map((box) => ({ ...box, top: box.top - top }))
    const offset = now.scrollY - canvasTop
    const canvasHeight = pond.size.height
    const moment = { now, nowMs, offset, canvasHeight, wet }
    const page = pieces.read(moment)
    const { floats, films } = page

    const river = { climbs, ...screen }
    pond.forgetFilms(new Set(films.map(({ media }) => media)))
    pond.draw(bodiesOf(world), {
      top,
      fall: fallViewOf(world, river),
      isFlying: world.isFlying,
      river: riverStrengthOf(world, river, this.leastRiver),
      share,
      ahead: this.movedPx * (1 - share),
      floats,
      bands: this.bandsOf(page.sections, top),
      quiet: [...calmBoxes(page.words), ...floats, ...films],
      tidy: world.isFlying || world.isLate ? TIDY : 0,
      films,
      prints: pieces.sinkWords(page.words, moment),
      rules: pieces.sinkLines(page.lines, moment),
    })
    this.canvas.style.transform = `translateY(${canvasTop}px)`
  }

  /** The light sections that are on the canvas, by their heights in the water. */
  private bandsOf(
    sections: readonly { rect: DOMRect; ground: Band['ground'] }[],
    top: number
  ): Band[] {
    const viewTop = this.world.view.top
    const bottom = top + this.pond.size.height
    return sections
      .map(({ rect, ground }) => ({
        start: rect.top + viewTop,
        end: rect.bottom + viewTop,
        ground,
      }))
      .filter(({ start, end }) => end > top && start < bottom)
  }

  /** Lets the gold lines at the top feel the fish. */
  private tellTheLines(seconds: number) {
    if (this.isSmall || seconds === 0) return
    if (journey() > this.screen.height * 1.2) return
    const detail = swimmersOf(this.world).map(
      ({ swimmingBody: { velocity }, nose }): SwimmerSpot => ({
        x: nose.x,
        y: nose.y - this.lastScroll,
        vx: velocity.x * seconds * 2.6,
        vy: velocity.y * seconds * 2.6,
      })
    )
    window.dispatchEvent(new CustomEvent(SWIMMERS_EVENT, { detail }))
  }

  /** Gives up sharpness first, then detail, then company, then the pond. */
  private ease(slowSpells: number, meanMs: number, onGiveUp: () => void) {
    const { world, pond } = this
    const say = (what: string) =>
      console.info(`[koi] ${meanMs.toFixed(0)} ms a frame, ${what}`)
    if (this.sharpness > 1) {
      this.sharpness = Math.max(1, this.sharpness * 0.75)
      this.layAgain()
      say('less sharp now')
    } else if (pond.water.detail > 0.5) {
      pond.water.detail = 0.5
      say('less water now')
    } else if (world.most > 0) {
      world.most = 0
      say('one fish left')
    } else if (slowSpells > 6) {
      say('pond closed')
      onGiveUp()
    }
  }
}

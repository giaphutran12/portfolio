import type { SwimmerSpot } from '@/components/effects/field/messages'
import { SWIMMERS_EVENT } from '@/components/effects/field/signal'
import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import type { DragonRig } from '@/components/effects/koi/falling/fall-scene'
import {
  type BorderLine,
  borderLineBox,
  findBorderLines,
  putUnder,
} from '@/components/effects/koi/page-parts/border-lines'
import { Covers } from '@/components/effects/koi/page-parts/covers'
import {
  boxOf,
  findWords,
  WordPictures,
  type Words,
} from '@/components/effects/koi/page-parts/word-pictures'
import type { Box } from '@/components/effects/koi/shared/box'
import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import type { Swimmer } from '@/components/effects/koi/swimming/swimmer'
import {
  type Band,
  type Calm,
  type Drip,
  type Line,
  Pond,
  type Push,
} from '@/components/effects/koi/water/pond'
import {
  alongBody,
  around,
  calmFor,
  flanksOf,
  touches,
} from '@/components/effects/koi/water/touched-areas'
import type { FallView } from '@/components/effects/koi/water/water-strokes'
import { ClimbingWorld } from '@/components/effects/koi/world/climbing-world'
import { World } from '@/components/effects/koi/world/world'
import { isClimbing, journey } from '@/lib/climb'
import { Floats } from './floating-media'
import { Judge } from './frame-rate-judge'
import { groundOf, layRiver, layRoom, openFalls } from './page-layout'

const SMALL_SCREEN = 800
/** Pixels of the canvas for one of the page, at most. */
const SHARPEST = 2
const MARGIN = 0.14
const MOST_TICKS = 4
const WATER_SETTLES = 1.4
/** Share of the loose ink that stays off the words over the page. */
const TIDY = 0.85
const TRACE_GAP_MS = 180

interface Trace {
  box: Box
  age: number
}

interface Ring {
  x: number
  y: number
  force: number
  age: number
}

const sharpnessNow = () => Math.min(window.devicePixelRatio, SHARPEST)

const tallFor = (height: number) => Math.round(height * (1 + MARGIN * 2))

/** Gives the canvas its size before anything is drawn on it. */
export function sizeCanvas(canvas: HTMLCanvasElement) {
  const tall = tallFor(window.innerHeight)
  const sharpness = sharpnessNow()
  canvas.style.height = `${tall}px`
  canvas.width = Math.round(canvas.clientWidth * sharpness)
  canvas.height = Math.round(tall * sharpness)
}

/** Joins the world to the page: where things are, what is wet, what is seen. */
export class PondLife {
  readonly world: World
  private canvas: HTMLCanvasElement
  readonly pond: Pond
  private pictures: WordPictures
  private words: Words[] = []
  private rules: BorderLine[] = []
  private lids = new Covers()
  private floats = new Floats(this.lids)
  private sections: { element: Element; ground: Band['ground'] }[] = []
  private seen = new Set<Element>()
  private seer: IntersectionObserver
  private screen = { width: 1, height: 1 }
  private top = 0
  private lastTop = 0
  /** How far the window moved through the water in the last tick. */
  private moved = 0
  private frame = 0
  private last = 0
  private owed = 0
  private isSmall: boolean
  private sharpness: number
  private judge: Judge
  private traces: Trace[] = []
  private lastTrace = 0
  private rings: Ring[] = []
  /** Ink that falls into the water in the next tick. */
  drips: Drip[] = []
  pointer: { x: number; y: number; at: number } | null = null
  private bands: Band[] = []
  /** The hero is at the bottom, and the reader comes to the fall from below. */
  private readonly climbs = isClimbing()
  /** With water from the very top there is a little river there already. */
  private leastRiver: number

  constructor(
    canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    { beast, onGiveUp }: { beast: DragonRig; onGiveUp: () => void }
  ) {
    this.canvas = canvas
    this.leastRiver = isOnlyWater() ? 0.24 : 0
    this.isSmall = window.innerWidth < SMALL_SCREEN
    this.sharpness = sharpnessNow()
    const Story = this.climbs ? ClimbingWorld : World
    this.world = new Story(
      {
        width: canvas.clientWidth,
        height: window.innerHeight,
        top: window.scrollY,
      },
      this.stage(),
      { seed: 4, most: this.isSmall ? 1 : 3, beast }
    )
    this.pond = new Pond(gl, this.world.river)
    this.pictures = new WordPictures(gl)
    this.judge = new Judge((step, mean) => this.ease(step, mean, onGiveUp))
    this.seer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) this.seen.add(target)
          else {
            this.seen.delete(target)
            const words = this.words.find(({ element }) => element === target)
            if (words) this.pictures.forget(words)
          }
        }
      },
      { rootMargin: '15% 0px' }
    )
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
    this.lastTop = window.scrollY
  }

  /** Draws one picture that nobody sees, so the card knows all of it. */
  rehearse() {
    const { pond, world } = this
    const { x, y } = world.mainAnimal.nose
    pond.record([world.mainAnimal.animalBody], true, [
      { x, y, size: 9, seed: 0, kind: 'pearl' },
    ])
    this.draw(this.canvasTop(), 1)
  }

  private stage(): WaterEffects {
    return {
      splash: (x, y, plan) => this.pond.water.splash(x, y, plan),
      ring: (x, y, force) => this.rings.push({ x, y, force, age: 0 }),
      streak: (x, y, way, reach) => this.pond.water.streak(x, y, way, reach),
    }
  }

  resize() {
    for (const _ of this.lay());
  }

  private *lay(): Generator<void> {
    const width = this.canvas.clientWidth
    const height = window.innerHeight
    this.screen = { width, height }
    this.world.view.width = width
    this.world.view.height = height
    const tall = tallFor(height)
    this.pond.resize({ width, height: tall, ratio: this.sharpness })
    this.canvas.style.height = `${tall}px`
    yield
    layRiver(this.world, this.screen)
    yield

    for (const words of this.words) this.pictures.forget(words)
    this.seer.disconnect()
    this.seen.clear()
    const main = document.getElementById('main-content')
    const footer = document.querySelector('footer')
    const parts = [...(main?.children ?? []), footer].filter(
      (part) => part instanceof HTMLElement
    )
    this.words = []
    for (const rule of this.rules) putUnder(rule, false)
    this.rules = []
    for (const part of parts) {
      this.words.push(...findWords(part))
      yield
      if (part === footer) continue
      this.rules.push(...findBorderLines(part))
      yield
    }
    this.sections = Array.from(
      document.querySelectorAll('[data-tone="light"]'),
      (element) => ({ element, ground: groundOf(element) })
    )
    for (const { element } of this.words) this.seer.observe(element)
    if (main) this.lids.find(main)
    yield
    yield* layRoom(this.world, this.words, width)
    this.laidFor = `${width}x${height}x${document.documentElement.scrollHeight}`
  }

  private laidFor = ''

  /** The page may have changed. Lays it again only if it really did. */
  refit() {
    const { innerHeight } = window
    const { scrollHeight } = document.documentElement
    const now = `${this.canvas.clientWidth}x${innerHeight}x${scrollHeight}`
    if (now !== this.laidFor) this.resize()
  }

  start() {
    if (this.frame) return
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  point(x: number, y: number) {
    const now = performance.now()
    const { pointer } = this
    if (pointer) {
      const seconds = Math.max(8, now - pointer.at) / 1000
      const speed = Math.hypot(x - pointer.x, y - pointer.y) / seconds
      this.world.rush = {
        x,
        y: y + window.scrollY - this.held,
        speed: Math.min(speed, 4000),
      }
    }
    this.pointer = { x, y, at: now }
    this.world.gaze = { x, y: y + window.scrollY - this.held }
  }

  leave() {
    this.pointer = null
    this.world.rush = null
    this.world.gaze = null
  }

  feed(x: number, y: number) {
    this.world.feed(x, y + window.scrollY - this.held)
  }

  drop() {
    this.stop()
    this.seer.disconnect()
    for (const words of this.words) this.pictures.forget(words)
    this.pictures.drop()
    for (const rule of this.rules) putUnder(rule, false)
    this.pond.drop()
    openFalls(false)
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const elapsed = Math.max(0, now - this.last)
    this.last = now
    const began = performance.now()
    const { world, pond } = this

    this.owed = Math.min(this.owed + elapsed / 1000, TICK * MOST_TICKS)
    const top = window.scrollY
    const ticks = Math.floor(this.owed / TICK + 1e-6)
    for (let i = 0; i < ticks; i++) {
      const scroll = mix(this.lastTop, top, (i + 1) / ticks)
      const before = world.view.top
      world.tick(scroll)
      this.moved = world.view.top - before
      const waterTop = this.canvasTop() - this.held
      const { swimmers, figures } = this.cast()
      pond.water.step(TICK, this.waterView(waterTop), world.carried)
      const hasJumped = world.takeJump()
      if (hasJumped) this.moved = 0
      pond.record(figures, hasJumped, world.food)
      pond.stir(this.pushes(), this.takeDrips(swimmers), {
        top: waterTop,
        shift: i === 0 ? waterTop - this.top : 0,
        current:
          world.activity === 'swim' ? world.river.speedAt(waterTop) * 0.5 : 0,
      })
      if (i === 0) this.top = waterTop
      this.age()
    }
    if (ticks > 0) this.lastTop = top
    this.owed -= ticks * TICK
    this.draw(this.canvasTop(), clamp(this.owed / TICK))
    this.tellTheLines(elapsed / 1000)
    this.judge.note(elapsed, performance.now() - began, world)
  }

  private canvasTop() {
    const { height } = this.screen
    const most = document.documentElement.scrollHeight - this.pond.size.height
    return Math.round(
      clamp(window.scrollY - height * MARGIN, 0, Math.max(0, most))
    )
  }

  /** How far the water is behind the page, while the fall holds still. */
  private get held() {
    return window.scrollY - this.world.view.top
  }

  private waterView(top: number) {
    const { width, height } = this.pond.size
    return { size: [width, height] as const, top }
  }

  private cast(): { swimmers: readonly Swimmer[]; figures: AnimalBody[] } {
    const { mainAnimal, others, activity } = this.world
    const swimmers = activity === 'swim' ? [mainAnimal, ...others] : others
    return {
      swimmers,
      figures: [
        mainAnimal.animalBody,
        ...others.map(({ animalBody }) => animalBody),
      ],
    }
  }

  /**
   * What stirs the surface. A click sends out one ring; a body sends out fine
   * crests from both its flanks, pulse after pulse along its skin.
   */
  private pushes(): Push[] {
    const { world } = this
    const { mainAnimal, others, activity } = world
    const bodies = activity === 'scene' ? others : [mainAnimal, ...others]
    const found = bodies.flatMap(({ animalBody }) =>
      flanksOf(animalBody, world.clock)
    )
    for (const { x, y, force, age } of this.rings) {
      const near = rise(0.22, 0, age)
      if (near > 0) found.push([x, y, 60 + age * 700, 0, 0, force * 4.4 * near])
    }
    return found
  }

  private takeDrips(swimmers: readonly Swimmer[]): Drip[] {
    const { drips, world } = this
    this.drips = []
    for (const crumb of world.foodPieces) {
      if (!crumb.isEaten) drips.push([crumb.x, crumb.y, 7, 0.42])
    }
    for (const { swimmingBody, length } of swimmers) {
      const tail = swimmingBody.links.at(-1)
      if (!tail) continue
      const beat = Math.abs(
        (tail.vx - tail.flow.x) * -tail.ty + (tail.vy - tail.flow.y) * tail.tx
      )
      const ink = clamp((beat / length - 1.1) * 0.045, 0, 0.11)
      if (ink > 0.004) drips.push([tail.x, tail.y, length * 0.045, ink])
    }
    if (world.isFlying) {
      const tail = world.mainAnimal.animalBody.spine.at(-1)
      const fast = clamp(world.flight.speed / 1100 - 0.2, 0, 1)
      if (tail && fast > 0) drips.push([tail.x, tail.y, 11, 0.12 * fast])
    }
    return drips
  }

  private age() {
    for (const ring of this.rings) ring.age += TICK
    this.rings = this.rings.filter(({ age }) => age < 0.24)
    for (const trace of this.traces) trace.age += TICK
    this.traces = this.traces.filter(({ age }) => age < WATER_SETTLES)
  }

  /** Where the surface moves, in page pixels. */
  private wetBoxes(): Box[] {
    const { swimmers } = this.cast()
    const { world } = this
    const boxes = swimmers.map(({ swimmingBody, length }) =>
      around(swimmingBody.links, length * 0.42)
    )
    if (world.isFlying) boxes.push(...alongBody(world.mainAnimal.animalBody))
    for (const { x, y } of this.rings) {
      boxes.push({ left: x - 260, top: y - 260, width: 520, height: 520 })
    }
    if (this.last - this.lastTrace > TRACE_GAP_MS) {
      this.lastTrace = this.last
      for (const box of boxes) this.traces.push({ box, age: 0 })
    }
    return [...boxes, ...this.traces.map(({ box }) => box)]
  }

  private draw(canvasTop: number, share: number) {
    const { pond, canvas, world } = this
    const offset = window.scrollY - canvasTop
    const top = canvasTop - this.held
    /** Bodies are drawn between two ticks, but the window is at the last. */
    const ahead = this.moved * (1 - share)
    const wet = this.wetBoxes().map((box) => ({ ...box, top: box.top - top }))

    this.lids.look()
    const places = this.words.map((words) => {
      const isSeen = this.seen.has(words.element) && !this.isHidden(words)
      const box = isSeen ? boxOf(words) : null
      if (box) box.top += offset
      return { words, box }
    })
    const lines = this.rules.map((rule) => {
      const box = borderLineBox(rule)
      return {
        rule,
        isHidden: this.lids.hides(rule.element, box),
        line: { ...box, top: box.top + offset, paint: rule.paint },
      }
    })
    const { floats, films } = this.floats.read(wet, {
      now: this.last,
      offset,
      most: pond.size.height,
    })
    pond.forgetFilms(new Set(films.map(({ media }) => media)))
    this.bands = this.findBands(top)

    // Everything is read by now. From here on the page is only written to.
    const near: { words: Words; box: Box }[] = []
    const quiet: Calm[] = []
    let waiting: Words | null = null
    this.pictures.turn()
    for (const { words, box } of places) {
      if (box) quiet.push(calmFor(box))
      const isWet = box && wet.some((spot) => touches(spot, box))
      if (isWet && this.pictures.sink(words)) near.push({ words, box })
      else this.pictures.surface(words)
      if (box && !words.texture) waiting ??= words
    }
    if (waiting) this.pictures.prepare(waiting)
    const rules = this.linesUnder(lines, wet)
    const { figures } = this.cast()
    pond.draw(
      figures,
      {
        top,
        fall: this.fallView(),
        height: world.isFlying ? 60 : 0,
        river: this.riverStrength(),
        share,
        ahead,
        floats,
        bands: this.bands,
        quiet: [
          ...quiet,
          ...[...floats, ...films].map((box) => ({ ...box, soft: 54 })),
        ],
        tidy: world.isFlying || world.isLate ? TIDY : 0,
        films,
        rules,
      },
      near.map(({ words }) => words),
      near.map(({ box }) => box)
    )
    canvas.style.transform = `translateY(${canvasTop}px)`
  }

  private isHidden({ element }: Words) {
    /** Links that are not open yet have a place, but nothing to show. */
    if (element.closest('[inert]')) return true
    return this.lids.hides(element, element.getBoundingClientRect())
  }

  /** The fall, as the camera of the scene sees it. */
  private fallView(): FallView | null {
    const { world, screen } = this
    const { fallStretch, view, fallScene, activity, storyProgress } = world
    if (!fallStretch || world.isFlying) return null
    const { climbs } = this
    const left = (fallStretch.start - view.top) * (climbs ? -1 : 1)
    if (left > screen.height * 1.25) return null
    const edge = climbs ? Math.min : Math.max
    const middle = edge(fallStretch.start, view.top) + screen.height / 2
    /** From below all of the fall is in sight, from above its lip comes first. */
    const near = climbs ? 1 : rise(0.55, 0, left / screen.height)
    return {
      shot: fallScene.shotAt(activity === 'scene' ? storyProgress : 0),
      origin: [screen.width / 2, middle],
      roof: fallStretch.start + mix(30, -420, near),
      dry: activity === 'scene' ? rise(0.35, 0.5, storyProgress) : 0,
    }
  }

  /** Thin lines a body touches. The pond draws those itself, bent. */
  private linesUnder(
    places: readonly { rule: BorderLine; line: Line; isHidden: boolean }[],
    wet: readonly Box[]
  ): Line[] {
    const lines: Line[] = []
    for (const { rule, line, isHidden } of places) {
      const isNear = !isHidden && wet.some((spot) => touches(spot, line))
      putUnder(rule, isNear)
      if (isNear) lines.push(line)
    }
    return lines
  }

  /** The river grows from nothing at the hero to the fall. */
  private riverStrength(): number {
    const { fall, height: page } = this.world.river.bed
    const { top } = this.world.view
    const { climbs } = this
    if (!fall || (climbs ? top < fall.top : top > fall.bottom)) return 0
    const { height } = this.screen
    const way = climbs
      ? clamp((page - height * 1.5 - top) / (page - height * 1.5 - fall.bottom))
      : clamp((top - height * 0.5) / (fall.top - height))
    const { activity, storyProgress } = this.world
    const left = activity === 'scene' ? rise(0.42, 0.28, storyProgress) : 1
    return Math.max(way ** 0.8, this.leastRiver) * left
  }

  private findBands(top: number): Band[] {
    const low = top + this.pond.size.height
    const { held } = this
    return this.sections
      .map(({ element, ground }) => {
        const rect = element.getBoundingClientRect()
        return {
          start: rect.top + window.scrollY - held,
          end: rect.bottom + window.scrollY - held,
          ground,
        }
      })
      .filter(({ start, end }) => end > top && start < low)
  }

  /** Lets the gold lines at the top feel the fish. */
  private tellTheLines(seconds: number) {
    if (this.isSmall || seconds === 0) return
    const top = this.lastTop
    if (journey() > this.screen.height * 1.2) return
    const { swimmers } = this.cast()
    const spots = swimmers.map(({ swimmingBody, nose }): SwimmerSpot => {
      const { x, y } = swimmingBody.velocity
      return {
        x: nose.x,
        y: nose.y - top,
        vx: x * seconds * 2.6,
        vy: y * seconds * 2.6,
      }
    })
    window.dispatchEvent(new CustomEvent(SWIMMERS_EVENT, { detail: spots }))
  }

  /** Gives up sharpness first, then detail, then company, then the pond. */
  private ease(step: number, mean: number, onGiveUp: () => void) {
    const say = (what: string) =>
      console.info(`[koi] ${mean.toFixed(0)} ms a frame, ${what}`)
    if (this.sharpness > 1) {
      this.sharpness = Math.max(1, this.sharpness * 0.75)
      this.resize()
      say('less sharp now')
    } else if (this.pond.water.detail > 0.5) {
      this.pond.water.detail = 0.5
      say('less water now')
    } else if (this.world.most > 0) {
      this.world.most = 0
      say('one fish left')
    } else if (step > 6) {
      say('pond closed')
      onGiveUp()
    }
  }
}

const isOnlyWater = () =>
  new URLSearchParams(window.location.search).get('back') === 'water'

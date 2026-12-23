import type { SwimmerSpot } from '@/components/effects/field/messages'
import { SWIMMERS_EVENT } from '@/components/effects/field/signal'
import { holdPlace, isClimbing, journey } from '@/lib/climb'
import type { Beast } from './beast/scene'
import { ClimbingWorld, spanOf } from './climbing-world'
import type { Figure } from './figure'
import { Judge } from './judge'
import { Lids } from './lids'
import { clamp, mix, rise } from './numbers'
import {
  type Band,
  type Calm,
  type Drip,
  type Film,
  type Float,
  type Line,
  Pond,
  type Push,
} from './pond'
import { findRules, putUnder, type Rule, ruleBox } from './rules'
import { type Stage, TICK } from './stage'
import type { Swimmer } from './swimmer'
import type { FallView } from './water'
import {
  type Box,
  boxOf,
  findWords,
  PADDING,
  WordPictures,
  type Words,
} from './words'
import { World } from './world'

const SMALL_SCREEN = 800
/** Pixels of the canvas for one of the page, at most. */
const SHARPEST = 2
const MARGIN = 0.14
const MOST_TICKS = 4
/**
 * Crests off the flanks of a body: page pixels between two places that push,
 * how far a push reaches past the skin, how strong it is, how many times a
 * second it swells, and how long one swell is on the skin.
 */
const CREST = {
  gap: 24,
  reach: 18,
  force: 7.5,
  beat: 1.8,
  length: 118,
} as const
const WATER_SETTLES = 1.4
const MOST_FILMS = 2
const MOST_PHOTOS = 8
/** Page pixels beside a body in which words may still be bent. */
const LENS_REACH = 64
/** Share of the loose ink that stays off the words over the page. */
const TIDY = 0.85
/** The dragon circles these, and flies across them. */
const LAST_WORDS = '#contact h2'
/** Things lower than this are buttons, and count as words. */
const LEAST_PICTURE = 90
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

const touches = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  a.left + a.width > b.left &&
  a.top < b.top + b.height &&
  a.top + a.height > b.top

/** Joins the world to the page: where things are, what is wet, what is seen. */
export class PondLife {
  readonly world: World
  private canvas: HTMLCanvasElement
  readonly pond: Pond
  private pictures: WordPictures
  private words: Words[] = []
  private rules: Rule[] = []
  private lids = new Lids()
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
  private found: readonly HTMLElement[] = []
  private foundAt = Number.NEGATIVE_INFINITY
  /** The hero is at the bottom, and the reader comes to the fall from below. */
  private readonly climbs = isClimbing()
  /** With water from the very top there is a little river there already. */
  private leastRiver: number

  constructor(
    canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    { beast, onGiveUp }: { beast: Beast; onGiveUp: () => void }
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
    const { x, y } = world.leader.nose
    pond.record([world.leader.figure], true, [
      { x, y, size: 9, seed: 0, kind: 'pearl' },
    ])
    this.draw(this.canvasTop(), 1)
  }

  private stage(): Stage {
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
    this.layRiver(width, height)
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
      this.rules.push(...findRules(part))
      yield
    }
    this.sections = Array.from(
      document.querySelectorAll('[data-tone="light"]'),
      (element) => ({ element, ground: groundOf(element) })
    )
    for (const { element } of this.words) this.seer.observe(element)
    if (main) this.lids.find(main)
    yield
    yield* this.layRoom(width)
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

  /** Tells the world where the page is empty. */
  private *layRoom(width: number): Generator<void> {
    const { scrollY } = window
    const { world } = this
    const last = document.querySelector(LAST_WORDS)
    const end = last?.getBoundingClientRect()
    world.words = end?.width
      ? {
          x: end.left + end.width / 2,
          y: world.wet(end.top + scrollY + end.height / 2),
        }
      : null
    const words = this.words.flatMap(({ element, lines }) => {
      /** It is meant to fly over those. */
      if (element === last) return []
      const home = element.getBoundingClientRect()
      return lines.map((line) => ({
        ...line,
        left: home.left + line.left,
        top: world.wet(home.top + scrollY + line.top),
        isPicture: false,
      }))
    })
    const floating = [...document.querySelectorAll('[data-floats]')]
    const rest = floating.map((element) => {
      const box = element.getBoundingClientRect()
      return {
        left: box.left,
        top: world.wet(box.top + scrollY),
        width: box.width,
        height: box.height,
        isPicture: box.height >= LEAST_PICTURE,
      }
    })
    const people = peopleIn(document.querySelector('footer [role="img"]'))
    world.people = people && {
      ...people,
      top: world.wet(people.top + scrollY),
    }
    const crowd = people
      ? [
          {
            ...people,
            top: world.wet(people.top + scrollY),
            isPicture: false,
            isPeople: true,
          },
        ]
      : []
    const { scrollHeight } = document.documentElement
    yield
    yield* world.room.lay(width, scrollHeight, [...words, ...rest, ...crowd])
  }

  private layRiver(width: number, height: number) {
    const { world } = this
    const { scrollY } = window
    const rect = document.querySelector('[data-falls]')?.getBoundingClientRect()
    const start = (rect?.top ?? 0) + scrollY
    const travel = (rect?.height ?? 0) - height
    const { climbs } = this
    world.span = travel > height ? spanOf(climbs, { top: start, travel }) : null
    const top = world.span?.start ?? 0
    world.river.lay({
      width,
      height: document.documentElement.scrollHeight,
      fall: world.span ? { top, bottom: top + height } : null,
      isBelow: climbs,
    })
    world.scene.lay(width, height)
    const picture = document
      .querySelector('footer [role="img"]')
      ?.getBoundingClientRect()
    /** On a page that climbs the last picture is above everything. */
    const hasFloor = !climbs && picture?.height
    world.floor = hasFloor
      ? world.wet(picture.top + scrollY)
      : Number.POSITIVE_INFINITY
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
          world.beat === 'swim' ? world.river.speedAt(waterTop) * 0.5 : 0,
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

  private cast(): { swimmers: readonly Swimmer[]; figures: Figure[] } {
    const { leader, others, beat } = this.world
    const swimmers = beat === 'swim' ? [leader, ...others] : others
    return {
      swimmers,
      figures: [leader.figure, ...others.map(({ figure }) => figure)],
    }
  }

  /**
   * What stirs the surface. A click sends out one ring; a body sends out fine
   * crests from both its flanks, pulse after pulse along its skin.
   */
  private pushes(): Push[] {
    const { world } = this
    const { leader, others, beat } = world
    const bodies = beat === 'scene' ? others : [leader, ...others]
    const found = bodies.flatMap(({ figure }) => flanksOf(figure, world.clock))
    for (const { x, y, force, age } of this.rings) {
      const near = rise(0.22, 0, age)
      if (near > 0) found.push([x, y, 60 + age * 700, 0, 0, force * 4.4 * near])
    }
    return found
  }

  private takeDrips(swimmers: readonly Swimmer[]): Drip[] {
    const { drips, world } = this
    this.drips = []
    for (const crumb of world.crumbs) {
      if (!crumb.isEaten) drips.push([crumb.x, crumb.y, 7, 0.42])
    }
    for (const { body, length } of swimmers) {
      const tail = body.links.at(-1)
      if (!tail) continue
      const beat = Math.abs(
        (tail.vx - tail.flow.x) * -tail.ty + (tail.vy - tail.flow.y) * tail.tx
      )
      const ink = clamp((beat / length - 1.1) * 0.045, 0, 0.11)
      if (ink > 0.004) drips.push([tail.x, tail.y, length * 0.045, ink])
    }
    if (world.isAir) {
      const tail = world.leader.figure.line.at(-1)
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
    const boxes = swimmers.map(({ body, length }) =>
      around(body.links, length * 0.42)
    )
    if (world.isAir) boxes.push(...alongBody(world.leader.figure))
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
      const box = ruleBox(rule)
      return {
        rule,
        isHidden: this.lids.hides(rule.element, box),
        line: { ...box, top: box.top + offset, paint: rule.paint },
      }
    })
    const { floats, films } = this.floats(offset, wet)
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
        height: world.isAir ? 60 : 0,
        river: this.riverStrength(),
        share,
        ahead,
        floats,
        bands: this.bands,
        quiet: [
          ...quiet,
          ...[...floats, ...films].map((box) => ({ ...box, soft: 54 })),
        ],
        tidy: world.isAir || world.isLate ? TIDY : 0,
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
    const { span, view, scene, beat, at } = world
    if (!span || world.isAir) return null
    const { climbs } = this
    const left = (span.start - view.top) * (climbs ? -1 : 1)
    if (left > screen.height * 1.25) return null
    const edge = climbs ? Math.min : Math.max
    const middle = edge(span.start, view.top) + screen.height / 2
    /** From below all of the fall is in sight, from above its lip comes first. */
    const near = climbs ? 1 : rise(0.55, 0, left / screen.height)
    return {
      shot: scene.shotAt(beat === 'scene' ? at : 0),
      origin: [screen.width / 2, middle],
      roof: span.start + mix(30, -420, near),
      dry: beat === 'scene' ? rise(0.35, 0.5, at) : 0,
    }
  }

  /** Thin lines a body touches. The pond draws those itself, bent. */
  private linesUnder(
    places: readonly { rule: Rule; line: Line; isHidden: boolean }[],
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
    const { beat, at } = this.world
    const left = beat === 'scene' ? rise(0.42, 0.28, at) : 1
    return Math.max(way ** 0.8, this.leastRiver) * left
  }

  /** The page is only searched twice a second, it rarely changes. */
  private floating(): readonly HTMLElement[] {
    if (this.last - this.foundAt > 500) {
      this.foundAt = this.last
      this.found = Array.from(document.querySelectorAll('[data-floats]'))
    }
    return this.found
  }

  /**
   * Films and photos under a body are bent with the surface, the films while
   * they play. Everything else that floats, such as buttons, stays dry.
   */
  private floats(
    offset: number,
    wet: readonly Box[]
  ): { floats: Float[]; films: Film[] } {
    const floats: Float[] = []
    const films: Film[] = []
    const most = this.pond.size.height
    let playing = 0
    let photos = 0
    for (const element of this.floating()) {
      const box = floatOf(element, offset, most)
      if (!box) continue
      const media = mediaOf(element)
      if (!media) {
        floats.push(box)
        continue
      }
      if (!wet.some((spot) => touches(spot, box))) continue
      if (this.lids.hides(element, element.getBoundingClientRect())) continue
      const isFilm = media instanceof HTMLVideoElement
      if (isFilm ? playing >= MOST_FILMS : photos >= MOST_PHOTOS) continue
      const frame = floatOf(media, offset, most)
      if (!frame) continue
      if (isFilm) playing += 1
      else photos += 1
      films.push({
        ...frame,
        corner: Math.max(frame.corner, box.corner),
        media,
        lean: leanOf(media),
        buttons: Array.from(element.querySelectorAll('button')).flatMap(
          (button) => floatOf(button, offset, most) ?? []
        ),
      })
    }
    this.pond.forgetFilms(new Set(films.map(({ media }) => media)))
    return { floats, films }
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
    const spots = swimmers.map(({ body, nose }): SwimmerSpot => {
      const { x, y } = body.velocity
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

/**
 * Gives the fall the length of its story, or takes it back. A reader who is
 * already below it stays with the same words.
 */
function openFalls(isOpen: boolean) {
  const root = document.documentElement
  const open = () => {
    if (isOpen) root.dataset.pond = 'open'
    else delete root.dataset.pond
  }
  if (isClimbing()) {
    holdPlace(open)
    return
  }
  const mark = document.querySelector('[data-falls] + *')
  const before = mark?.getBoundingClientRect().top ?? 0
  open()
  const after = mark?.getBoundingClientRect().top ?? 0
  if (before < 0 && Math.abs(after - before) > 1) {
    window.scrollBy({ top: after - before, behavior: 'instant' })
  }
}

const isOnlyWater = () =>
  new URLSearchParams(window.location.search).get('back') === 'water'

/** Strokes of water stay away from a block. */
const calmFor = (box: Box): Calm => ({
  left: box.left + PADDING - 10,
  top: box.top + PADDING - 10,
  width: Math.max(0, box.width - PADDING * 2 + 20),
  height: Math.max(0, box.height - PADDING * 2 + 20),
  soft: 54,
})

/** The colour a section really has. Cream, if it cannot be read. */
function groundOf(element: Element): Band['ground'] {
  const { backgroundColor } = getComputedStyle(element)
  const [r, g, b] = backgroundColor.match(/[\d.]+/g)?.map(Number) ?? []
  if (r === undefined || g === undefined || b === undefined) {
    console.warn(
      `[koi] a light section has no plain colour: ${backgroundColor}`
    )
    return [0.937, 0.906, 0.847]
  }
  return [r / 255, g / 255, b / 255]
}

/** Narrow pushes along a body, stronger and weaker as its skin runs by. */
function flanksOf(figure: Figure, clock: number): Push[] {
  const { line } = figure
  const found: Push[] = []
  let far: number = CREST.gap
  let run = 0
  for (let i = 1; i < line.length; i++) {
    const spot = line[i]
    const last = line[i - 1]
    if (!(spot && last)) continue
    const step = Math.hypot(spot.x - last.x, spot.y - last.y)
    far += step
    run += step
    if (far < CREST.gap) continue
    far = 0
    const half = figure.halfAt(i / (line.length - 1))
    const swell = Math.sin(
      (clock * CREST.beat + run / CREST.length) * Math.PI * 2
    )
    const force = CREST.force * rise(3, 16, half) * (0.5 + 0.5 * swell)
    if (force < 0.05) continue
    found.push([spot.x, spot.y, half + CREST.reach, 0, 0, force])
  }
  return found
}

/** Where a long body bends the page: a chain of small boxes, not one large. */
function alongBody({ line, unit, head }: Figure): Box[] {
  const step = 10
  const room = unit + LENS_REACH
  const [x, y] = head.frame.at
  const boxes = [around([{ x, y }], unit * 2.6 + LENS_REACH)]
  for (let i = 0; i < line.length - 1; i += step) {
    boxes.push(around(line.slice(i, i + step + 1), room))
  }
  return boxes
}

/** The last pictures as they are drawn, and the most the people take of any. */
const PICTURE = { width: 2560, height: 1440 } as const
const PEOPLE = { right: 0.5, top: 0.1, phoneTop: 0.5 } as const

/**
 * The people on the left of the last picture. The dragon flies beside them.
 * The picture fills its box from the lower left corner.
 */
function peopleIn(picture: Element | null): Box | null {
  const box = picture?.getBoundingClientRect()
  if (!(picture && box && box.height > 0)) return null
  if (box.height > box.width) {
    const height = box.height * (1 - PEOPLE.phoneTop)
    return {
      left: box.left,
      top: box.bottom - height,
      width: box.width,
      height,
    }
  }
  const scale = Math.max(box.width / PICTURE.width, box.height / PICTURE.height)
  const top = Math.max(
    box.top,
    box.bottom - PICTURE.height * scale * (1 - PEOPLE.top)
  )
  return {
    left: box.left,
    top,
    width: Math.min(box.width, PICTURE.width * scale * PEOPLE.right),
    height: box.bottom - top,
  }
}

function around(spots: Iterable<{ x: number; y: number }>, room: number): Box {
  let left = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  let high = Number.POSITIVE_INFINITY
  let low = Number.NEGATIVE_INFINITY
  for (const { x, y } of spots) {
    left = Math.min(left, x)
    right = Math.max(right, x)
    high = Math.min(high, y)
    low = Math.max(low, y)
  }
  return {
    left: left - room,
    top: high - room,
    width: right - left + room * 2,
    height: low - high + room * 2,
  }
}

/** The film that plays in there, or else its picture. */
function mediaOf(
  element: HTMLElement
): HTMLVideoElement | HTMLImageElement | null {
  const video = element.querySelector('video')
  if (video && video.readyState >= 2 && video.currentTime > 0) return video
  const image = element.querySelector('img')
  const isReady = image?.complete && image.naturalWidth > 0
  return isReady && element.childElementCount < 4 ? image : null
}

const LEANS = new WeakMap<Element, readonly [number, number]>()

/** Which part of a picture shows when it is cut off to fit its frame. */
function leanOf(media: HTMLElement): readonly [number, number] {
  const known = LEANS.get(media)
  if (known) return known
  const parts = getComputedStyle(media).objectPosition.split(' ')
  const [x = 50, y = 50] = parts.map((part) => Number.parseFloat(part))
  const lean = [x / 100, y / 100] as const
  LEANS.set(media, lean)
  return lean
}

/** Null for anything that is not on the canvas, which is `most` tall. */
function floatOf(
  element: HTMLElement,
  offset: number,
  most: number
): Float | null {
  const { left, top, width, height } = element.getBoundingClientRect()
  const isAway = top + offset > most || top + offset + height < 0
  if (!width || isAway) return null
  const scale = element.offsetWidth ? width / element.offsetWidth : 1
  const corner = Number.parseFloat(getComputedStyle(element).borderRadius)
  return {
    left,
    top: top + offset,
    width,
    height,
    corner: Math.min((corner || 0) * scale, height / 2, width / 2),
  }
}

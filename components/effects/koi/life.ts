import type { SwimmerSpot } from '@/components/effects/field/messages'
import { SWIMMERS_EVENT } from '@/components/effects/field/signal'
import type { Beast } from './beast/scene'
import type { Figure } from './figure'
import { Judge } from './judge'
import { clamp, mix, rise } from './numbers'
import {
  type Calm,
  type Drip,
  type Film,
  type Float,
  Pond,
  type Push,
} from './pond'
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
import { type Stage, TICK, World } from './world'

const SMALL_SCREEN = 800
const MARGIN = 0.14
const MOST_TICKS = 4
/** Places along the flying body that push the page aside. */
const AIR_PUSHES = 22
const WATER_SETTLES = 2.2
const MOST_FILMS = 2
const MOST_PHOTOS = 3
const LARGE_LETTERS = 40
/** Behind words a flying body keeps a fifth of its ink. */
const BEHIND_WORDS = 0.8
const BEHIND_PEOPLE = 0.97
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

const sharpnessNow = () =>
  Math.min(window.devicePixelRatio, window.innerWidth < SMALL_SCREEN ? 1.5 : 2)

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
  private seen = new Set<Element>()
  private seer: IntersectionObserver
  private screen = { width: 1, height: 1 }
  private top = 0
  private lastTop = 0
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
  private bands: [number, number][] = []
  /** Lines of text outside the main part that he must not cover. */
  private others: readonly HTMLElement[] = []
  private footerPicture: Element | null = null
  private found: readonly HTMLElement[] = []
  private foundAt = Number.NEGATIVE_INFINITY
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
    this.world = new World(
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
    pond.record([world.leader.figure], true)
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
    this.words = []
    for (const part of main?.children ?? []) {
      if (part instanceof HTMLElement) this.words.push(...findWords(part))
      yield
    }
    for (const { element } of this.words) this.seer.observe(element)
    this.others = Array.from(document.querySelectorAll('footer a, footer p'))
    this.footerPicture = document.querySelector('footer [role="img"]')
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
    const words = this.words.flatMap(({ element, lines }) => {
      const home = element.getBoundingClientRect()
      return lines.map((line) => ({
        ...line,
        left: home.left + line.left,
        top: world.wet(home.top + scrollY + line.top),
        isPicture: false,
      }))
    })
    const rest = [
      ...document.querySelectorAll('[data-floats]'),
      ...this.others,
    ].map((element) => {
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
    const crowd = people
      ? [{ ...people, top: world.wet(people.top + scrollY), isPicture: false }]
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
    world.span = travel > height ? { start, travel } : null
    world.river.lay({
      width,
      height: document.documentElement.scrollHeight,
      fall: world.span ? { top: start, bottom: start + height } : null,
    })
    world.scene.lay(width, height)
    const picture = document
      .querySelector('footer [role="img"]')
      ?.getBoundingClientRect()
    world.floor = picture?.height
      ? world.wet(picture.top + scrollY)
      : Number.POSITIVE_INFINITY
    const words = document.querySelector('#contact h2')?.getBoundingClientRect()
    world.ending = words?.width
      ? {
          x: words.left + words.width / 2,
          y: world.wet(words.top + scrollY + words.height / 2),
          width: words.width,
          height: words.height,
        }
      : null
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
      world.tick(scroll)
      const waterTop = this.canvasTop() - this.held
      const { swimmers, figures } = this.cast()
      pond.water.step(TICK, this.waterView(waterTop), world.carried)
      pond.record(figures, world.takeJump())
      pond.stir(this.pushes(swimmers), this.takeDrips(swimmers), {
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

  private cast(): { swimmers: Swimmer[]; figures: Figure[] } {
    const { leader, others, beat } = this.world
    const swimmers = beat === 'swim' ? [leader, ...others] : others
    return {
      swimmers,
      figures: [leader.figure, ...others.map(({ figure }) => figure)],
    }
  }

  /** Bodies shove the surface: words, films and photos bend under them. */
  private pushes(swimmers: readonly Swimmer[]): Push[] {
    const found: Push[] = []
    for (const { body, length } of swimmers) {
      for (const share of [0.04, 0.2, 0.38, 0.56, 0.74, 0.92]) {
        const link = body.links[Math.round(share * (body.links.length - 1))]
        if (!link) continue
        const fx = (link.vx - link.flow.x) * 0.0052
        const fy = (link.vy - link.flow.y) * 0.0052
        found.push([
          link.x,
          link.y,
          length * mix(0.3, 0.2, share),
          clamp(fx, -4, 4),
          clamp(fy, -4, 4),
          mix(3.4, 1.4, share),
        ])
      }
    }
    const { world } = this
    if (world.isAir) {
      const { figure } = world.leader
      const { line } = figure
      const strong = clamp(world.flight.speed / 420, 0.7, 1.7)
      for (let i = 0; i < AIR_PUSHES; i++) {
        const at = Math.round((i / AIR_PUSHES) * (line.length - 6))
        const spot = line[at]
        const next = line[at + 4]
        if (!(spot && next)) continue
        const far = Math.hypot(spot.x - next.x, spot.y - next.y) || 1
        const half = figure.halfAt(at / (line.length - 1))
        const own = strong * rise(4, 16, half)
        found.push([
          spot.x,
          spot.y,
          half * 3.6 + 14,
          ((spot.x - next.x) / far) * 2.6 * own,
          ((spot.y - next.y) / far) * 2.6 * own,
          3.1 * own,
        ])
      }
    }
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
    if (world.isAir) {
      const { line, unit } = world.leader.figure
      boxes.push(around(line, unit * 3))
    }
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
    const wet = this.wetBoxes().map((box) => ({ ...box, top: box.top - top }))

    const places = this.words.map((words) => {
      const box = this.seen.has(words.element) ? boxOf(words) : null
      if (box) box.top += offset
      return { words, box }
    })
    const { floats, films } = this.floats(offset, wet)
    this.bands = this.findBands(top)

    // Everything is read by now. From here on the page is only written to.
    const near: { words: Words; box: Box }[] = []
    const quiet: Calm[] = []
    let waiting: Words | null = null
    this.pictures.turn()
    for (const { words, box } of places) {
      if (box) quiet.push(...calmFor(words, box))
      const isWet = box && wet.some((spot) => touches(spot, box))
      if (isWet && this.pictures.sink(words)) near.push({ words, box })
      else this.pictures.surface(words)
      if (box && !words.texture) waiting ??= words
    }
    if (waiting) this.pictures.prepare(waiting)
    const { figures } = this.cast()
    pond.draw(
      figures,
      {
        top,
        fall: this.fallView(),
        height: world.isAir ? 60 : 0,
        river: this.riverStrength(),
        share,
        floats,
        bands: this.bands,
        quiet: [
          ...quiet,
          ...this.otherWords(offset),
          ...[...floats, ...films].map((box) => ({
            ...box,
            soft: 54,
            water: 1,
            ink: 0,
          })),
        ],
        shy: world.isAir || world.isLate ? 1 : 0,
        films,
      },
      near.map(({ words }) => words),
      near.map(({ box }) => box)
    )
    canvas.style.transform = `translateY(${canvasTop}px)`
  }

  /** The fall, as the camera of the scene sees it. */
  private fallView(): FallView | null {
    const { world, screen } = this
    const { span, view, scene, beat, at } = world
    if (!span || world.isAir) return null
    if (span.start - view.top > screen.height * 1.25) return null
    const middle = Math.max(span.start, view.top) + screen.height / 2
    const near = rise(0.55, 0, (span.start - view.top) / screen.height)
    return {
      shot: scene.shotAt(beat === 'scene' ? at : 0),
      origin: [screen.width / 2, middle],
      roof: span.start + mix(30, -420, near),
      dry: beat === 'scene' ? rise(0.35, 0.5, at) : 0,
    }
  }

  /** Links and lines in the footer: he flies there too, but never over them. */
  private otherWords(offset: number): Calm[] {
    const most = this.pond.size.height
    const calm: Calm[] = []
    for (const element of this.others) {
      const box = floatOf(element, offset, most)
      if (box) calm.push({ ...box, soft: 22, water: 1, ink: BEHIND_WORDS })
    }
    const people = peopleIn(this.footerPicture)
    if (people && people.top < window.innerHeight) {
      const top = people.top + offset
      calm.push({ ...people, top, soft: 120, water: 1, ink: BEHIND_PEOPLE })
    }
    return calm
  }

  /** The river grows from nothing at the top to the lip of the fall. */
  private riverStrength(): number {
    const { fall } = this.world.river.bed
    const { top } = this.world.view
    if (!fall || top > fall.bottom) return 0
    const { height } = this.screen
    const way = clamp((top - height * 0.5) / (fall.top - height))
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
      })
      for (const button of element.querySelectorAll('button')) {
        const hole = floatOf(button, offset, most)
        if (hole) floats.push(hole)
      }
    }
    this.pond.forgetFilms(new Set(films.map(({ media }) => media)))
    return { floats, films }
  }

  private findBands(top: number): [number, number][] {
    const low = top + this.pond.size.height
    return Array.from(
      document.querySelectorAll('[data-tone="light"]'),
      (section): [number, number] => {
        const rect = section.getBoundingClientRect()
        const { held } = this
        return [
          rect.top + window.scrollY - held,
          rect.bottom + window.scrollY - held,
        ]
      }
    ).filter(([start, end]) => end > top && start < low)
  }

  /** Lets the gold lines at the top feel the fish. */
  private tellTheLines(seconds: number) {
    if (this.isSmall || seconds === 0) return
    const top = this.lastTop
    if (top > this.screen.height * 1.2) return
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
  const mark = document.querySelector('[data-falls] + *')
  const before = mark?.getBoundingClientRect().top ?? 0
  if (isOpen) root.dataset.pond = 'open'
  else delete root.dataset.pond
  const after = mark?.getBoundingClientRect().top ?? 0
  if (before < 0 && Math.abs(after - before) > 1) {
    window.scrollBy({ top: after - before, behavior: 'instant' })
  }
}

const isOnlyWater = () =>
  new URLSearchParams(window.location.search).get('back') === 'water'

/** Water stays away from a block, a flying body fades behind its letters. */
function calmFor({ lines, fontSize }: Words, box: Box): Calm[] {
  const left = box.left + PADDING
  const top = box.top + PADDING
  const isLarge = fontSize >= LARGE_LETTERS
  const calm: Calm[] = [
    {
      left: left - 10,
      top: top - 10,
      width: Math.max(0, box.width - PADDING * 2 + 20),
      height: Math.max(0, box.height - PADDING * 2 + 20),
      soft: 54,
      water: 1,
      ink: 0,
    },
  ]
  for (const line of lines) {
    const inset = isLarge ? line.height * 0.14 : 0
    calm.push({
      left: left + line.left - 4,
      top: top + line.top + inset,
      width: line.width + 8,
      height: line.height - inset * 2,
      soft: isLarge ? 34 : 18,
      water: 0,
      ink: BEHIND_WORDS,
    })
  }
  return calm
}

/** The last pictures as they are drawn, and the share the people take. */
const PICTURE = { width: 2560, height: 1440 } as const
const PEOPLE = { right: 0.5, top: 0.42, tallTop: 0.1 } as const
/** The one scene that fills its height. */
const TALL_SCENE = '/baldwin-'

/**
 * The people on the left of the last picture. The dragon passes behind them.
 * The picture fills its box from the lower left corner.
 */
function peopleIn(picture: Element | null): Box | null {
  const box = picture?.getBoundingClientRect()
  if (!(picture && box && box.height > 0)) return null
  const scale = Math.max(box.width / PICTURE.width, box.height / PICTURE.height)
  const shown = picture.querySelector<HTMLElement>('[data-shown]')
  const isTall = shown?.style.backgroundImage.includes(TALL_SCENE)
  const free = isTall ? PEOPLE.tallTop : PEOPLE.top
  const top = Math.max(
    box.top,
    box.bottom - PICTURE.height * scale * (1 - free)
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

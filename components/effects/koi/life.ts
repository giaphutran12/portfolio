import type { SwimmerSpot } from '@/components/effects/field/messages'
import { SWIMMERS_EVENT } from '@/components/effects/field/signal'
import type { Figure } from './figure'
import { Judge } from './judge'
import { clamp, mix, rise } from './numbers'
import {
  type Calm,
  type Drip,
  type Film,
  type Float,
  type Look,
  Pond,
  type Push,
} from './pond'
import type { HeadFile } from './sculpt/file'
import type { Swimmer } from './swimmer'
import type { Wader } from './water'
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
/** Longest step of the scene in one picture, in seconds. */
const SLOWEST_STEP = 0.05
const WATER_SETTLES = 2.2
const MOST_FILMS = 2
const LARGE_LETTERS = 40
/** Behind words a flying body keeps a fifth of its ink. */
const BEHIND_WORDS = 0.8
/** Pictures lower than this are buttons, and count as words. */
const LEAST_PICTURE = 90
/** The footer lies over the end of the last section and hides it slowly. */
const FOOTER_FADE = 90
const TRACE_GAP_MS = 180
/** Where the water tips over and where it lands, in shares of the window. */
const LIP = 0.25
const FOOT = 0.92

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

const touches = (a: Box, b: Box) =>
  a.left < b.left + b.width &&
  a.left + a.width > b.left &&
  a.top < b.top + b.height &&
  a.top + a.height > b.top

/** Joins the world to the page: where things are, what is wet, what is seen. */
export class PondLife {
  readonly world: World
  private canvas: HTMLCanvasElement
  private pond: Pond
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
  private style: number
  private traces: Trace[] = []
  private lastTrace = 0
  private rings: Ring[] = []
  private drips: Drip[] = []
  pointer: { x: number; y: number; at: number } | null = null
  private bands: [number, number][] = []
  private isResting = false
  private found: readonly HTMLElement[] = []
  private foundAt = Number.NEGATIVE_INFINITY
  /** With water from the very top there is a little river there already. */
  private leastRiver: number

  constructor(
    canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    head: HeadFile,
    { onGiveUp, style }: { onGiveUp: () => void; style: number }
  ) {
    this.canvas = canvas
    this.style = style
    this.leastRiver = isOnlyWater() ? 0.24 : 0
    this.isSmall = window.innerWidth < SMALL_SCREEN
    this.sharpness = Math.min(window.devicePixelRatio, this.isSmall ? 1.5 : 2)
    this.world = new World(
      {
        width: canvas.clientWidth,
        height: window.innerHeight,
        top: window.scrollY,
      },
      this.stage(),
      { seed: 4, most: this.isSmall ? 1 : 3 }
    )
    openFalls(true)
    this.pond = new Pond(gl, this.world.river, head)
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
    this.resize()
    this.world.start()
  }

  private stage(): Stage {
    return {
      splash: (x, y, plan) => this.pond.water.splash(x, y, plan),
      puff: (x, y, plan) => this.pond.water.puff(x, y, plan),
      ink: (x, y, size, amount) => this.drips.push([x, y, size, amount]),
      ring: (x, y, force) => this.rings.push({ x, y, force, age: 0 }),
      streak: (x, y, way, reach) => this.pond.water.streak(x, y, way, reach),
    }
  }

  resize() {
    const width = this.canvas.clientWidth
    const height = window.innerHeight
    this.screen = { width, height }
    this.world.view.width = width
    this.world.view.height = height
    const tall = Math.round(height * (1 + MARGIN * 2))
    this.pond.resize({ width, height: tall, ratio: this.sharpness })
    this.canvas.style.height = `${tall}px`
    this.layRiver(width)

    for (const words of this.words) this.pictures.forget(words)
    this.seer.disconnect()
    this.seen.clear()
    const main = document.getElementById('main-content')
    this.words = main ? findWords(main) : []
    for (const { element } of this.words) this.seer.observe(element)
    this.layRoom(width)
  }

  /** Tells the world where the page is empty. */
  private layRoom(width: number) {
    const { scrollY } = window
    const words = this.words.flatMap(({ element, lines }) => {
      const home = element.getBoundingClientRect()
      return lines.map((line) => ({
        ...line,
        left: home.left + line.left,
        top: home.top + scrollY + line.top,
        isPicture: false,
      }))
    })
    const pictures = Array.from(
      document.querySelectorAll('[data-floats]'),
      (element) => {
        const {
          left,
          top,
          width: wide,
          height,
        } = element.getBoundingClientRect()
        return {
          left,
          top: top + scrollY,
          width: wide,
          height,
          isPicture: height >= LEAST_PICTURE,
        }
      }
    )
    const { scrollHeight } = document.documentElement
    this.world.room.lay(width, scrollHeight, [...words, ...pictures])
  }

  private layRiver(width: number) {
    const place = document.querySelector('[data-falls]')
    const rect = place?.getBoundingClientRect()
    const { height } = this.screen
    const start = (rect?.top ?? 0) + window.scrollY
    const travel = (rect?.height ?? 0) - height
    this.world.span = travel > height ? { start, travel } : null
    const half =
      width < SMALL_SCREEN ? width * 0.47 : clamp(width * 0.28, 300, 500)
    this.world.river.lay({
      width,
      height: document.documentElement.scrollHeight,
      fall: rect?.height
        ? {
            top: start + height * LIP,
            bottom: start + height * FOOT,
            left: width / 2 - half,
            right: width / 2 + half,
          }
        : null,
    })
    this.pond.water.lay()
    this.world.scene.lay({
      width,
      height,
      lip: height * LIP,
      foot: height * FOOT,
      climbX: (y) => this.world.river.climbX(start + y),
    })
    const end = document.querySelector('#contact')?.getBoundingClientRect()
    const picture = document
      .querySelector('footer [role="img"]')
      ?.getBoundingClientRect()
    this.world.floor = end?.height
      ? end.bottom + window.scrollY - FOOTER_FADE
      : Number.POSITIVE_INFINITY
    this.world.picture = picture?.height
      ? picture.top + window.scrollY + picture.height * 0.2
      : Number.POSITIVE_INFINITY
    const words = document.querySelector('#contact h2')?.getBoundingClientRect()
    this.world.ending = words?.width
      ? {
          x: words.left + words.width / 2,
          y: words.top + window.scrollY + words.height / 2,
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

  setStyle(style: number) {
    this.style = style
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
    const { width, height } = this.screen
    this.world.gaze = {
      x: clamp((x / width) * 2 - 1, -1, 1),
      y: clamp(1 - (y / height) * 2, -1, 1),
    }
  }

  leave() {
    this.pointer = null
    this.world.rush = null
    this.world.gaze = { x: 0, y: 0 }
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
      const share = (i + 1) / ticks
      world.tick(mix(this.lastTop, top, share))
      if (world.isCovered) continue
      const waterTop = this.canvasTop() - this.held
      const { swimmers, figures } = this.cast()
      const waders = this.waders(swimmers)
      pond.water.step(TICK * world.tempo, this.waterView(waterTop), waders)
      const hasJumped = world.takeJump()
      pond.record(figures, hasJumped || this.isResting)
      this.isResting = false
      pond.stir(this.pushes(swimmers), this.takeDrips(swimmers), {
        top: waterTop,
        shift: i === 0 ? waterTop - this.top : 0,
        current: world.isAir ? 0 : world.river.speedAt(world.view.top) * 0.5,
      })
      if (i === 0) this.top = waterTop
      this.age()
    }
    if (ticks > 0) this.lastTop = top
    this.owed -= ticks * TICK
    world.showScene(top, Math.min(elapsed / 1000, SLOWEST_STEP))
    if (world.isCovered) this.rest()
    else this.draw(this.canvasTop(), clamp(this.owed / TICK))
    this.tellTheLines(elapsed / 1000)
    this.judge.note(elapsed, performance.now() - began, world)
  }

  /** The footer covers the water: give the words back and draw nothing. */
  private rest() {
    if (this.isResting) return
    this.isResting = true
    for (const words of this.words) this.pictures.surface(words)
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

  /** Everything the falling water has to go round. */
  private waders(swimmers: readonly Swimmer[]): Wader[] {
    const { world } = this
    if (world.beat !== 'scene' || world.at > 0.21) return [...swimmers]
    const { scene } = world
    const { top } = world.view
    const spot = (share: number) => {
      const { x, y } = scene.wetAt(share)
      return { x, y: y + top }
    }
    const length = scene.small
    return [
      {
        nose: spot(0),
        heading: -Math.PI / 2,
        length,
        body: { through: { x: 0, y: -520 }, at: (far) => spot(far / length) },
      },
      ...swimmers,
    ]
  }

  private waterView(top: number) {
    const { width, height } = this.pond.size
    return { size: [width, height] as const, top }
  }

  private cast(): { swimmers: Swimmer[]; figures: Figure[] } {
    const { world } = this
    const { leader, others, isRope, beat } = world
    const swimmers = isRope || beat === 'gone' ? others : [leader, ...others]
    return { swimmers, figures: swimmers.map(({ figure }) => figure) }
  }

  /** Bodies shove the surface. In the air only a breath of it arrives. */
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
    if (world.isAir && world.beat !== 'away') {
      const { line, unit, eaten } = world.flight.figure
      const strong = clamp(world.flight.speed / 900, 0.3, 1.8)
      for (let i = 0; i < 12; i++) {
        if (i / 12 < eaten) continue
        const spot = line[i * 5]
        const next = line[i * 5 + 2]
        if (!(spot && next)) continue
        const far = Math.hypot(spot.x - next.x, spot.y - next.y) || 1
        found.push([
          spot.x,
          spot.y,
          unit * 1.5,
          ((spot.x - next.x) / far) * 2.1 * strong,
          ((spot.y - next.y) / far) * 2.1 * strong,
          1.7 * strong,
        ])
      }
    }
    if (world.beat === 'scene' && world.at < 0.21) {
      for (const share of [0.02, 0.25, 0.5, 0.75, 1]) {
        const { x, y } = world.scene.wetAt(share)
        found.push([x, y + world.view.top, 34, 0, 2.6, 2.4])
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
    if (world.isAir && world.beat !== 'away' && world.eaten === 0) {
      const tail = world.flight.figure.line.at(-1)
      const fast = clamp(world.flight.speed / 1100 - 0.2, 0, 1)
      if (tail && fast > 0) drips.push([tail.x, tail.y, 13, 0.14 * fast])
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
    if (world.isAir && world.beat !== 'away') {
      boxes.push(around(world.flight.figure.line, 210))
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
    const { pond, canvas, screen, world } = this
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
    const { swimmers, figures } = this.cast()
    pond.draw(
      figures,
      swimmers,
      {
        top,
        shift: 0,
        eye: [screen.width / 2, top + offset + screen.height / 2],
        style: this.style,
        beast: this.beast(top, offset),
        lens: this.lens(),
        middle: offset + screen.height / 2,
        height: world.isAir ? world.flight.z : 0,
        river: this.riverStrength(),
        share,
        loud:
          world.beat === 'dive' || (world.beat === 'gone' && world.age < 2)
            ? 1
            : 0,
        floats,
        bands: this.bands,
        quiet: [
          ...quiet,
          ...floats.map((box) => ({ ...box, soft: 54, water: 1, ink: 0 })),
          ...films.map((box) => ({ ...box, soft: 8, water: 1, ink: 1 })),
        ],
        shy: world.shy,
        films,
      },
      near.map(({ words }) => words),
      near.map(({ box }) => box)
    )
    canvas.style.transform = `translateY(${canvasTop}px)`
  }

  /** The great creature: in the scene, or over the page. */
  private beast(top: number, offset: number): Look['beast'] {
    const { world, screen } = this
    const { height } = this.pond.size
    if (world.beat === 'scene') {
      const { camera, flash } = world.scene
      const aside = offset + screen.height / 2 - height / 2
      return {
        drawn: world.scene.drawn(),
        camera: { ...camera, y: camera.y - aside / camera.zoom },
        flash,
      }
    }
    if (!world.isAir || world.beat === 'away') return null
    const { scale } = world.flight.figure
    return {
      drawn: world.dragon.drawn(),
      camera: {
        x: screen.width / 2 / scale,
        y: (top + height / 2) / scale,
        zoom: scale,
      },
      flash: 0,
    }
  }

  private lens(): Look['lens'] {
    const { world } = this
    if (world.beat === 'scene') return world.scene.water
    return { scale: 1, x: 0, y: 0, dry: 0 }
  }

  /** The river grows from nothing at the top to the lip of the fall. */
  private riverStrength(): number {
    const { fall } = this.world.river.bed
    const { top } = this.world.view
    if (!fall || top > fall.bottom) return 0
    const { height } = this.screen
    const way = clamp((top - height * 0.5) / (fall.top - height))
    return Math.max(way ** 0.8, this.leastRiver)
  }

  /** The page is only searched twice a second, it rarely changes. */
  private floating(): readonly HTMLElement[] {
    if (this.last - this.foundAt > 500) {
      this.foundAt = this.last
      this.found = Array.from(document.querySelectorAll('[data-floats]'))
    }
    return this.found
  }

  /** Photos and buttons stay dry. Films that play are bent instead. */
  private floats(
    offset: number,
    wet: readonly Box[]
  ): { floats: Float[]; films: Film[] } {
    const floats: Float[] = []
    const films: Film[] = []
    const most = this.pond.size.height
    for (const element of this.floating()) {
      const box = floatOf(element, offset, most)
      if (!box) continue
      const video = element.querySelector('video')
      const canBend =
        video !== null &&
        !video.paused &&
        video.readyState >= 2 &&
        films.length < MOST_FILMS &&
        wet.some((spot) => touches(spot, box))
      if (!canBend) {
        floats.push(box)
        continue
      }
      films.push({ ...box, video })
      for (const button of element.querySelectorAll('button')) {
        const hole = floatOf(button, offset, most)
        if (hole) floats.push(hole)
      }
    }
    this.pond.forgetFilms(new Set(films.map(({ video }) => video)))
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

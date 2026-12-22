import type { SwimmerSpot } from '@/components/effects/field/messages'
import { SWIMMERS_EVENT } from '@/components/effects/field/signal'
import type { Coat } from './anatomy'
import { clamp, mix, type Point } from './numbers'
import { type Float, Pond } from './pond'
import { type Scare, Swimmer, type Water } from './swimmer'
import { type Box, boxOf, findWords, WordPictures, type Words } from './words'

const LEADER: Coat = { light: 0.86, warm: 0.06, patches: 1, seed: 1.3 }
const COMPANIONS: readonly { coat: Coat; size: number }[] = [
  { coat: { light: 0.66, warm: 0.5, patches: 0, seed: 4.1 }, size: 0.72 },
  { coat: { light: 0.5, warm: 0.08, patches: 0.55, seed: 7.7 }, size: 0.6 },
  { coat: { light: 0.86, warm: 0.02, patches: 0.8, seed: 2.6 }, size: 0.52 },
]

const SMALL_SCREEN = 800
const MARGIN = 0.14
const SLOWEST_STEP = 1 / 24
const BIG_LETTERS = 26
const GOAL_TRIES = 14
const WATER_SETTLES = 1.6
const RING_SPEED = 330
const RING_LIFE = 1.9
const FRAMES_TO_JUDGE = 80
const SLOW_FRAME = 24
const HOPELESS_FRAME = 40
const LEADER_DRIFT = 0.03

interface Ring extends Point {
  age: number
}

interface Trace {
  box: Box
  age: number
}

const byChance = () => Math.random() - 0.5

function touches(a: Box, b: Box): boolean {
  return (
    a.left < b.left + b.width &&
    a.left + a.width > b.left &&
    a.top < b.top + b.height &&
    a.top + a.height > b.top
  )
}

/** Runs the pond: who swims where, and which words are under water. */
export class PondLife {
  private canvas: HTMLCanvasElement
  private pond: Pond
  private pictures: WordPictures
  private swimmers: Swimmer[] = []
  private words: Words[] = []
  private seen = new Set<Element>()
  private seer: IntersectionObserver
  private water: Water = { width: 1, height: 1 }
  private top = 0
  private scrollY = window.scrollY
  private frame = 0
  private last = 0
  pointer: Scare | null = null
  private splash: (Point & { force: number }) | null = null
  private rings: Ring[] = []
  private traces: Trace[] = []
  private goalAge = 0
  private goalScroll = 0
  private lastGoal: Element | null = null
  private isSmall: boolean
  private sharpness: number
  judged = { frames: 0, ms: 0 }
  private onGiveUp: () => void

  constructor(
    canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    onGiveUp: () => void
  ) {
    this.canvas = canvas
    this.onGiveUp = onGiveUp
    this.pond = new Pond(gl)
    this.pictures = new WordPictures(gl)
    this.isSmall = window.innerWidth < SMALL_SCREEN
    this.sharpness = Math.min(window.devicePixelRatio, this.isSmall ? 1.5 : 2)
    this.seer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) this.seen.add(target)
          else this.seen.delete(target)
        }
      },
      { rootMargin: '15% 0px' }
    )
    this.resize()
    this.stock()
  }

  resize() {
    const width = this.canvas.clientWidth
    const height = window.innerHeight
    this.water = { width, height }
    const tall = Math.round(height * (1 + MARGIN * 2))
    this.pond.resize({ width, height: tall, ratio: this.sharpness })
    this.canvas.style.height = `${tall}px`
    for (const swimmer of this.swimmers) swimmer.resize(this.water)

    for (const words of this.words) this.pictures.forget(words)
    this.seer.disconnect()
    this.seen.clear()
    const main = document.getElementById('main-content')
    this.words = main ? findWords(main) : []
    for (const { element } of this.words) this.seer.observe(element)
  }

  private stock() {
    const { width, height } = this.water
    const share = this.dragonShare()
    const leader = new Swimmer(
      { x: -width * 0.02, y: height * 0.52 },
      LEADER,
      this.water
    )
    leader.dragon = share
    this.swimmers = [leader]
    for (const [i, { coat, size }] of COMPANIONS.entries()) {
      if (this.isSmall && i > 0) break
      const start = {
        x: width * (i % 2 ? 1.12 : -0.2),
        y: height * (0.2 + 0.3 * i),
      }
      const fish = new Swimmer(start, coat, this.water, size)
      fish.goal = this.wander()
      this.swimmers.push(fish)
    }
    leader.goal = this.nextGoal()
  }

  start() {
    if (this.frame) return
    this.last = performance.now()
    this.scrollY = window.scrollY
    this.frame = requestAnimationFrame(this.tick)
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  point(x: number, y: number, rush: number) {
    this.pointer = { x, y, strength: clamp(0.35 + rush / 40, 0.35, 1.3) }
  }

  leave() {
    this.pointer = null
  }

  tap(x: number, y: number) {
    this.splash = { x, y, force: 1.7 }
    this.rings.push({ x, y, age: 0 })
    this.pointer = { x, y, strength: 2 }
  }

  drop() {
    this.stop()
    this.seer.disconnect()
    for (const words of this.words) this.pictures.forget(words)
    this.pond.drop()
  }

  private dragonShare(): number {
    const room = document.documentElement.scrollHeight - window.innerHeight
    if (room <= 0) return 0
    return clamp((window.scrollY / room - 0.03) / 0.92)
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const elapsed = now - this.last
    this.last = now
    const seconds = Math.min(elapsed / 1000, SLOWEST_STEP)

    const scrolled = window.scrollY - this.scrollY
    this.scrollY = window.scrollY
    this.move(seconds, scrolled)
    this.draw(seconds)
    this.tellTheLines(seconds)
    this.judge(elapsed)
  }

  private move(seconds: number, scrolled: number) {
    const { water, swimmers, pointer } = this
    const [leader] = swimmers
    if (!leader) return

    leader.dragon +=
      (this.dragonShare() - leader.dragon) * Math.min(1, seconds * 1.8)
    this.goalAge += seconds
    this.goalScroll += Math.abs(scrolled)
    const { goal, position } = leader
    const isThere =
      Math.hypot(goal.x - position.x, goal.y - position.y) < leader.girth * 3
    const isStale = this.goalScroll > water.height * 0.3
    const { y } = position
    const isOut = y < water.height * 0.2 || y > water.height * 0.9
    leader.hurry += ((isOut ? 1 : 0) - leader.hurry) * Math.min(1, seconds * 3)
    if (isThere || this.goalAge > 8 || isStale) {
      leader.goal = this.nextGoal(isStale ? 0.42 : 0.16)
      this.goalAge = 0
      this.goalScroll = 0
    }

    for (const [index, swimmer] of swimmers.entries()) {
      const isLeader = index === 0
      swimmer.drift(-scrolled * (isLeader ? LEADER_DRIFT : 0.55 + index * 0.1))
      this.keepNear(swimmer, isLeader)
      if (!isLeader) {
        const { goal: spot, position: at } = swimmer
        if (Math.hypot(spot.x - at.x, spot.y - at.y) < 120) {
          swimmer.goal = this.wander()
        }
        swimmer.giveWay(leader)
      }
      swimmer.swim(seconds, pointer)
    }
    if (pointer) pointer.strength *= Math.exp(-seconds * 1.4)
    if (pointer && pointer.strength < 0.2) pointer.strength = 0.2

    for (const ring of this.rings) ring.age += seconds
    this.rings = this.rings.filter(({ age }) => age < RING_LIFE)
    for (const trace of this.traces) {
      trace.age += seconds
      trace.box.top -= scrolled
    }
    this.traces = this.traces.filter(({ age }) => age < WATER_SETTLES)
    for (const ring of this.rings) ring.y -= scrolled
    if (Math.abs(scrolled) > water.height) this.traces = []
  }

  /** A long jump down the page must not leave the fish behind. */
  private keepNear(swimmer: Swimmer, isLeader: boolean) {
    const { height } = this.water
    const room = isLeader ? 30 : swimmer.length * 0.7 + 60
    const { y } = swimmer.position
    if (y < -room) {
      swimmer.drift(isLeader ? -room - y : height + room * 1.9 - y)
    } else if (y > height + room) {
      swimmer.drift(isLeader ? height + room - y : -room * 0.95 - y)
    }
  }

  private wander(): Point {
    const { width, height } = this.water
    return {
      x: width * (-0.05 + 1.1 * Math.random()),
      y: height * (0.05 + 0.9 * Math.random()),
    }
  }

  /** The leader likes big letters: it swims in one end and out the other. */
  private nextGoal(highest = 0.16): Point {
    const { width, height } = this.water
    const leader = this.swimmers[0]
    const choices = this.words
      .toSorted(byChance)
      .filter(
        ({ element, fontSize }) =>
          fontSize >= BIG_LETTERS &&
          this.seen.has(element) &&
          element !== this.lastGoal
      )
    for (const { element } of choices) {
      const box = element.getBoundingClientRect()
      const y = box.top + box.height * (0.35 + 0.3 * Math.random())
      if (y < height * highest || y > height * 0.92) continue
      this.lastGoal = element
      const isLeft = (leader?.position.x ?? 0) < box.left + box.width / 2
      return {
        x: clamp(isLeft ? box.right : box.left, width * 0.06, width * 0.94),
        y,
      }
    }
    this.lastGoal = null
    return this.openWater(highest)
  }

  /** A spot that no film or photo covers, when there is one. */
  private openWater(highest: number): Point {
    const { width, height } = this.water
    const covers = this.floats(0)
    const from = this.swimmers[0]?.position ?? { x: 0, y: 0 }
    let best: Point = { x: width / 2, y: height / 2 }
    let most = Number.NEGATIVE_INFINITY
    for (let i = 0; i < GOAL_TRIES; i++) {
      const x = width * (0.06 + 0.88 * Math.random())
      const y = height * mix(highest, 0.9, Math.random())
      const isCovered = covers.some(
        (box) =>
          x > box.left - 40 &&
          x < box.left + box.width + 40 &&
          y > box.top - 40 &&
          y < box.top + box.height + 40
      )
      const far = Math.min(Math.hypot(x - from.x, y - from.y), width * 0.6)
      const score = far - (isCovered ? width : 0)
      if (score > most) {
        most = score
        best = { x, y }
      }
    }
    return best
  }

  /** Where the water moves: round each body, behind it, and in rings. */
  private ripplingBoxes(): Box[] {
    const boxes: Box[] = []
    for (const { spine, girth } of this.swimmers) {
      let left = Number.POSITIVE_INFINITY
      let right = Number.NEGATIVE_INFINITY
      let top = Number.POSITIVE_INFINITY
      let bottom = Number.NEGATIVE_INFINITY
      for (let i = 0; i <= 6; i++) {
        const { x, y } = spine.place((i / 6) * spine.length, 0)
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
      const room = girth * 3 + 50
      boxes.push({
        left: left - room,
        top: top - room,
        width: right - left + room * 2,
        height: bottom - top + room * 2,
      })
    }
    return boxes
  }

  private ringBoxes(): Box[] {
    return this.rings.map(({ x, y, age }) => {
      const reach = 60 + age * RING_SPEED
      return {
        left: x - reach,
        top: y - reach,
        width: reach * 2,
        height: reach * 2,
      }
    })
  }

  private draw(seconds: number) {
    const { pond, canvas, water } = this
    const tall = pond.size.height
    const most = document.documentElement.scrollHeight - tall
    const top = Math.round(
      clamp(this.scrollY - water.height * MARGIN, 0, Math.max(0, most))
    )
    const shift = top - this.top
    this.top = top
    const offset = this.scrollY - top

    const rippling = this.ripplingBoxes()
    if (
      Math.floor(this.last / 200) !==
      Math.floor((this.last - seconds * 1000) / 200)
    ) {
      for (const box of rippling) this.traces.push({ box: { ...box }, age: 0 })
    }
    const wet = [
      ...rippling,
      ...this.ringBoxes(),
      ...this.traces.map(({ box }) => box),
    ]

    const near: { words: Words; box: Box }[] = []
    for (const words of this.words) {
      const box = this.seen.has(words.element) ? boxOf(words) : null
      const isWet = box && wet.some((spot) => touches(spot, box))
      if (isWet && this.pictures.sink(words)) near.push({ words, box })
      else this.pictures.surface(words)
    }

    const splash = this.splash && {
      ...this.splash,
      y: this.splash.y + offset,
    }
    this.splash = null
    pond.draw(
      this.swimmers,
      near.map(({ words }) => words),
      {
        offset,
        shift,
        splash,
        floats: this.floats(offset),
        bands: this.bands(offset),
      },
      near.map(({ box }) => box)
    )
    canvas.style.transform = `translateY(${top}px)`
  }

  private floats(offset: number): Float[] {
    const found: Float[] = []
    for (const element of document.querySelectorAll<HTMLElement>(
      '[data-floats]'
    )) {
      const { left, top, width, height } = element.getBoundingClientRect()
      if (top > this.water.height * 1.2 || top + height < -80 || !width)
        continue
      const scale = element.offsetWidth ? width / element.offsetWidth : 1
      const corner = Number.parseFloat(getComputedStyle(element).borderRadius)
      found.push({
        left,
        top: top + offset,
        width,
        height,
        corner: Math.min((corner || 0) * scale, height / 2, width / 2),
      })
    }
    return found
  }

  private bands(offset: number): [number, number][] {
    return Array.from(
      document.querySelectorAll('[data-tone="light"]'),
      (section): [number, number] => {
        const { top, bottom } = section.getBoundingClientRect()
        return [top + offset, bottom + offset]
      }
    ).filter(([top, bottom]) => bottom > 0 && top < this.pond.size.height)
  }

  /** Lets the gold lines feel the fish, on screens that can afford it. */
  private tellTheLines(seconds: number) {
    if (this.isSmall || seconds === 0) return
    const spots = this.swimmers.map(
      ({ position, heading, speed }): SwimmerSpot => {
        const pace = speed * seconds * 3.2
        return {
          x: position.x,
          y: position.y,
          vx: Math.cos(heading) * pace,
          vy: Math.sin(heading) * pace,
        }
      }
    )
    window.dispatchEvent(new CustomEvent(SWIMMERS_EVENT, { detail: spots }))
  }

  /** Gives up sharpness first, then company, then the pond itself. */
  private judge(elapsed: number) {
    const { judged } = this
    if (elapsed > 250) return
    judged.frames += 1
    judged.ms += elapsed
    if (judged.frames < FRAMES_TO_JUDGE) return
    const mean = judged.ms / judged.frames
    this.judged = { frames: 0, ms: 0 }
    if (mean < SLOW_FRAME) return

    if (this.sharpness > 1) {
      this.sharpness = Math.max(1, this.sharpness * 0.7)
      this.resize()
      console.info(`[koi] ${mean.toFixed(0)} ms a frame, less sharp now`)
    } else if (this.swimmers.length > 1) {
      this.swimmers.length = 1
      console.info(`[koi] ${mean.toFixed(0)} ms a frame, one fish left`)
    } else if (mean > HOPELESS_FRAME) {
      console.info(`[koi] ${mean.toFixed(0)} ms a frame, pond closed`)
      this.onGiveUp()
    }
  }
}

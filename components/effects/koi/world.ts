import { type Course, Flight } from './flight'
import { clamp, mix, type Point, rise, turnBetween } from './numbers'
import { type Dice, makeDice } from './random'
import { Ride } from './ride'
import { River } from './river'
import { Room } from './room'
import { Airborne } from './rope/airborne'
import { Dragon } from './rope/dragon'
import { fitOf, Scene } from './rope/stage'
import type { Vec } from './sculpt/clay'
import {
  type Character,
  type Crumb,
  characterOf,
  type Pool,
  type Rush,
  Swimmer,
} from './swimmer'

const PART = 1 / 120
export const TICK = 1 / 60
const MOST_CRUMBS = 9
/** How small a koi looks against the fall. */
const FAR_AWAY = 0.4
const LOOPS = 1.96
/** The loops begin above the words, on the way the zigzag comes in. */
const LOOP_START = Math.PI * 1.58
/** Fish keep at least this much water above the footer. */
const LEAST_WATER = 420
/** How long it stays away when the reader rests. */
const REST_SECONDS = 6.5
const CRUISE = 370
/** Its size over the page, against its size in the pose. */
const AFTERWARDS = 0.36
/** A smaller body turns in smaller circles. */
const TIGHT = 0.62
const CROSSINGS = 60
const ENTRANCE_SECONDS = 2.4
/** How fast the picture follows the scroll, a second. */
const FOLLOWING = 9
/** The koi shows itself this long after the scene begins. */
const ENTRY_SECONDS = 1.1
const LEAVE_SECONDS = 0.35
const UP = -Math.PI / 2
const DOWN = Math.PI / 2

/**
 * What the leader is doing. In `scene` the scroll moves it, everywhere else
 * time does.
 */
export type Beat =
  | 'swim'
  | 'plunge'
  | 'scene'
  | 'fly'
  | 'away'
  | 'leave'
  | 'rush'
  | 'circle'
  | 'dive'
  | 'gone'
  | 'return'

/** Where the page holds still for the scene, in page pixels. */
export interface Span {
  start: number
  /** How far the reader scrolls while it holds still. */
  travel: number
}

/** What the world asks of the painter: thrown water, mist, ink. */
export interface Stage {
  splash: (
    x: number,
    y: number,
    plan: {
      count: number
      force: number
      wide?: number
      up?: number
      bright?: number
      size?: number
    }
  ) => void
  puff: (
    x: number,
    y: number,
    plan: {
      vx?: number
      vy?: number
      life?: number
      size?: number
      thick?: number
      bright?: number
    }
  ) => void
  ink: (x: number, y: number, size: number, amount: number) => void
  ring: (x: number, y: number, force: number) => void
  /** A stroke of wind. */
  streak: (x: number, y: number, way: number, reach: number) => void
}

export interface View {
  width: number
  height: number
  top: number
}

export interface Words {
  x: number
  y: number
  width: number
  height: number
}

const LEADER: Character = {
  seed: 3.4,
  size: 1.12,
  bold: 1,
  lazy: 0.35,
  leaning: 0.3,
  tempo: 1,
  isLoner: false,
  depth: 24,
}

/** The whole story, with no page and no screen in it, so it can be tested. */
export class World {
  readonly river = new River()
  /** Where the page is empty. */
  readonly room = new Room()
  readonly leader: Swimmer
  /** The one creature of the scene and of the flight. */
  readonly dragon = new Dragon()
  readonly scene = new Scene(this.dragon)
  readonly flight = new Flight(new Airborne(this.dragon))
  span: Span | null = null
  /** How much of the scene is behind the reader, 0 to 1, smoothed. */
  at = 0
  /** Where the reader looks, -1 to 1 each way, for the head to follow. */
  gaze = { x: 0, y: 0 }
  private entry = 0
  private held = 0
  others: Swimmer[] = []
  crumbs: Crumb[] = []
  view: View
  /** How fast the reader moves down the page, smoothed. */
  pace = 0
  rush: Rush | null = null
  beat: Beat = 'swim'
  /** Seconds in this beat, in story time. */
  age = 0
  bites = 0
  /** 1 is real time, less is slow motion. */
  tempo = 1
  /** Share of the body already gone into the ink of the ending. */
  eaten = 0
  /** 1 while a flying body must fade behind words, 0 for fish. */
  shy = 0
  /** The words the ending belongs to, in page pixels. */
  ending: Words | null = null
  /** Where the water ends and the footer begins, in page pixels. */
  floor = Number.POSITIVE_INFINITY
  /** Where the picture in the footer begins. The dragon is gone by then. */
  picture = Number.POSITIVE_INFINITY
  most: number
  private stage: Stage
  private dice: Dice
  clock = 0
  private still = 0
  side = 1
  /** How much of the designed path is flown, 0 to 1. */
  private way = 0
  private spawned = 0
  private jumped = false
  private awayFor = 0
  private isHurried = false
  private lanes: readonly Point[] = []
  shot: Ride | null = null

  constructor(view: View, stage: Stage, { seed = 1, most = 3 } = {}) {
    this.view = view
    this.stage = stage
    this.most = most
    this.dice = makeDice(seed)
    this.leader = new Swimmer(LEADER, { x: 0.62, y: 0.6 })
  }

  /** Called once the river is laid and the screen is known. */
  start(scroll = this.view.top) {
    const { view, leader, river } = this
    this.held = this.heldAt(scroll)
    view.top = scroll - this.held
    const at = this.sceneAt(scroll)
    if (at >= 1) {
      this.becomeUnseen()
      return
    }
    if (at > -0.02) {
      this.enterScene(clamp(at))
      return
    }
    const flow = { x: 0, y: 0 }
    leader.figure.scale = this.distance()
    const x = view.width * 0.74
    const y = view.top + view.height * 0.78
    river.flowAt(x, y, flow)
    leader.place(x, y, UP + 0.4, leader.length * 0.6, flow)
    this.stock(true)
  }

  get isAir() {
    return AIR.has(this.beat)
  }

  /** The leader is drawn as the rope, not as one of the koi. */
  get isRope() {
    return this.isAir || this.beat === 'scene'
  }

  get isDragon() {
    return this.isAir || this.beat === 'gone'
  }

  /** True once when a body was put down somewhere else, out of view. */
  takeJump() {
    const was = this.jumped
    this.jumped = false
    return was
  }

  private go(beat: Beat) {
    this.beat = beat
    this.age = 0
  }

  feed(x: number, y: number) {
    if (y > this.floor - 40) return
    this.crumbs = this.crumbs.filter(({ isEaten }) => !isEaten)
    if (this.crumbs.length >= MOST_CRUMBS) this.crumbs.shift()
    this.crumbs.push({
      x,
      y,
      vx: (this.dice() - 0.5) * 12,
      vy: 0,
      age: 0,
      isEaten: false,
      seed: this.dice(),
    })
    this.stage.splash(x, y, { count: 5, force: 130, wide: 3 })
    this.stage.ring(x, y, 1)
  }

  /**
   * How much of the page lies between the water and the reader. The fall holds
   * still while the page runs on, so the water is behind by that much.
   */
  private heldAt(scroll: number): number {
    const { span } = this
    if (!span || scroll > span.start + span.travel) return 0
    return clamp(scroll - span.start, 0, span.travel)
  }

  /** Share of the scene at a scroll, below 0 before and above 1 after it. */
  private sceneAt(scroll: number): number {
    const { span } = this
    return span ? (scroll - span.start) / span.travel : Number.NaN
  }

  /** One sixtieth of a second. `scroll` is where the reader is now. */
  tick(scroll: number) {
    const held = this.heldAt(scroll)
    if (held !== this.held && this.isAir) {
      this.flight.shift(0, this.held - held)
    }
    this.held = held
    const top = scroll - held
    const scrolled = top - this.view.top
    this.view.top = top
    const quick = Math.abs(scrolled) > this.view.height * 1.5
    const pace = quick ? 0 : scrolled / TICK
    this.pace += (pace - this.pace) * 0.13
    if (Math.abs(this.pace) < 1) this.pace = 0
    this.still = Math.abs(this.pace) > 40 ? 0 : this.still + TICK

    const seconds = TICK * this.tempo
    this.shy += ((this.isAir ? 1 : 0) - this.shy) * 0.2
    this.clock += seconds
    this.age += seconds
    if (this.rush) this.rush.speed *= 0.82

    this.moveCrumbs(seconds)
    this.stock(false)
    const pool = this.pool()
    this.lead(seconds, scroll, pool)
    const scale = this.distance()
    for (const fish of this.others) {
      fish.figure.scale = scale
      for (let i = 0; i < 2; i++) fish.step(PART * this.tempo, pool)
      fish.pose(seconds)
      if (fish.ate) this.bite(fish, fish.ate)
    }
  }

  /**
   * The part of the screen that is water. Below the last words there is none,
   * so fish stay above the footer when the reader goes on.
   */
  private waters(): { view: View; pace: number } {
    const { view, floor, pace } = this
    const room = floor - view.top
    if (room >= view.height) return { view, pace }
    if (room >= LEAST_WATER) return { view: { ...view, height: room }, pace }
    return {
      view: { ...view, top: floor - LEAST_WATER, height: LEAST_WATER },
      pace: 0,
    }
  }

  /** The footer covers all of the screen. Nothing needs drawing there. */
  get isCovered() {
    return this.view.top > this.floor + 60
  }

  private pool(): Pool {
    const { beat, leader, flight, river, crumbs, rush } = this
    const { view, pace } = this.waters()
    return {
      river,
      view,
      pace,
      crumbs,
      rush,
      fish:
        this.isRope || beat === 'gone' ? this.others : [leader, ...this.others],
      shadow:
        this.isAir && flight.z > -100
          ? { x: flight.x + 30, y: flight.y + 60 }
          : null,
      clearing: null,
    }
  }

  private moveCrumbs(seconds: number) {
    const flow = { x: 0, y: 0 }
    for (const crumb of this.crumbs) {
      crumb.age += seconds
      this.river.flowAt(crumb.x, crumb.y, flow)
      this.pushByBodies(crumb, seconds)
      crumb.vx += (flow.x * 0.5 - crumb.vx) * Math.min(1, seconds * 1.6)
      crumb.vy += (26 + flow.y * 0.5 - crumb.vy) * Math.min(1, seconds * 1.6)
      crumb.x += crumb.vx * seconds
      crumb.y += crumb.vy * seconds
    }
    const low = Math.min(
      this.view.top + this.view.height * 1.25,
      this.floor - 20
    )
    this.crumbs = this.crumbs.filter(
      ({ isEaten, y, age }) => !isEaten && y < low && age < 24
    )
  }

  /** The water a passing body moves takes the food along. */
  private pushByBodies(crumb: Crumb, seconds: number) {
    for (const { body, length } of this.others) {
      for (const share of [0.1, 0.45, 0.95]) {
        const link = body.links[Math.round(share * (body.links.length - 1))]
        if (!link) continue
        const dx = crumb.x - link.x
        const dy = crumb.y - link.y
        const reach = length * 0.3
        const near = 1 - Math.hypot(dx, dy) / reach
        if (near <= 0) continue
        const pull = near * Math.min(1, seconds * 5)
        crumb.vx += (link.vx - crumb.vx) * pull
        crumb.vy += (link.vy - crumb.vy) * pull
      }
    }
  }

  private bite(fish: Swimmer, crumb: Crumb) {
    this.bites += 1
    fish.ate = null
    this.stage.splash(crumb.x, crumb.y, { count: 9, force: 210, wide: 6 })
    this.stage.ring(crumb.x, crumb.y, 1.6)
  }

  private lead(seconds: number, scroll: number, pool: Pool) {
    const at = this.sceneAt(scroll)
    if (this.isAir) {
      if (at < 1 && this.beat !== 'leave') this.go('leave')
      this.fly(seconds)
      if (this.beat === 'leave') this.leave(seconds, scroll)
      return
    }
    if (this.beat === 'gone') {
      if (at < 1) this.backToScene(scroll)
      else this.watchForReturn()
      return
    }
    if (this.beat === 'scene') {
      this.inScene(scroll, seconds)
      return
    }
    this.inWater(seconds, pool, at)
  }

  // ---------------------------------------------------------------- the scene

  /** Begins or ends the scene. The scroll does everything in between. */
  private inScene(scroll: number, seconds: number) {
    const { view, span, scene, stage, dice } = this
    const at = this.sceneAt(scroll)
    if (!span) return
    if (at >= 1 && this.at > 0.985) {
      this.becomeUnseen()
      return
    }
    if (scroll < span.start - view.height * 0.4) {
      this.backToWater()
      return
    }
    this.entry = Math.min(1, this.entry + seconds / ENTRY_SECONDS)
    if (this.at > 0.2) return
    const { x, y } = this.inPond(scene.nose, scroll)
    if (
      scene.above > -10 &&
      dice() < seconds * 90 * rise(0.15, 0.19, this.at)
    ) {
      stage.splash(x, y + 16, { count: 3, force: 420, wide: 2.2 })
    } else if (dice() < seconds * 22) {
      stage.splash(x, y, { count: 1.6, force: 260, wide: 2.6, size: 0.8 })
    }
    this.eatInScene({ x, y })
  }

  /** From the window to the water, while the camera stands still. */
  private inPond({ x, y }: Point, scroll: number): Point {
    return { x, y: y + scroll - this.held }
  }

  /** A bite in the fall gives it a kick upward. */
  private eatInScene(nose: Point) {
    for (const crumb of this.crumbs) {
      if (crumb.isEaten) continue
      if (Math.hypot(crumb.x - nose.x, crumb.y - nose.y) > 46) continue
      crumb.isEaten = true
      this.bites += 1
      this.scene.kick = 1
      this.stage.splash(nose.x, nose.y, { count: 14, force: 380, wide: 3 })
      this.stage.ring(nose.x, nose.y, 1.8)
    }
  }

  /**
   * Draws the scene for one picture on the screen. Called for every picture,
   * so the creature moves exactly with the scroll.
   */
  showScene(scroll: number, seconds: number) {
    const { span, scene, stage, gaze } = this
    if (this.beat !== 'scene' || !span) return
    const was = scene.above
    const goal = clamp(this.sceneAt(scroll))
    this.at += (goal - this.at) * (1 - Math.exp(-seconds * FOLLOWING))
    if (Math.abs(goal - this.at) < 1e-5) this.at = goal
    const below = Math.max(0, span.start - scroll)
    scene.sunk = (1 - this.entry) ** 2
    scene.pose(this.at, seconds, below, gaze)
    if (was < 0 !== scene.above < 0 && was !== 0) {
      const { x } = scene.nose
      const y = this.river.bed.fall?.top ?? scroll
      stage.splash(x, y, { count: 90, force: 760, wide: 2, size: 1.1 })
      stage.splash(x, y, { count: 18, force: 560, wide: 1.5, size: 2.6 })
      stage.ring(x, y, 3)
    }
  }

  private enterScene(at: number) {
    this.at = at
    this.entry = at > 0.02 ? 1 : 0
    this.scene.above = 0
    this.dragon.head.settle()
    this.jumped = true
    this.go('scene')
  }

  private backToScene(scroll: number) {
    this.flight.figure.faded = 0
    this.enterScene(clamp(this.sceneAt(scroll)))
  }

  /** The reader is above the fall again: it is a koi, and swims in. */
  private backToWater() {
    this.flight.figure.faded = 0
    this.go('plunge')
    this.leader.figure.scale = this.distance()
    this.catchUp(this.leader, true)
  }

  /** It fades into the dark, and the scene takes over where the reader is. */
  private leave(seconds: number, scroll: number) {
    const { figure } = this.flight
    figure.faded = Math.min(1, figure.faded + seconds / LEAVE_SECONDS)
    if (figure.faded < 1) return
    const { span, view } = this
    if (span && scroll < span.start - view.height * 0.4) this.backToWater()
    else this.backToScene(scroll)
  }

  // ------------------------------------------------------------- in the water

  private inWater(seconds: number, pool: Pool, at: number) {
    const { leader, view, river } = this
    const { fall } = river.bed
    leader.figure.scale = this.distance()
    if (this.beat === 'plunge' && at < 0 && !this.nearsFall()) this.go('swim')
    const { beat } = this
    if (beat === 'plunge' && this.meetFall(at)) return
    leader.order = beat === 'plunge' ? this.downTheFall() : null
    for (let i = 0; i < 2; i++) leader.step(PART * this.tempo, pool)
    leader.pose(seconds)
    if (leader.ate) this.bite(leader, leader.ate)
    if (at > 1) {
      if (leader.outOfView(seconds, pool) > 0.25) this.becomeUnseen()
      return
    }
    if (beat !== 'swim') return
    if (fall && this.nearsFall()) {
      this.go('plunge')
      return
    }
    if (leader.outOfView(seconds, pool) > 0.3 && view) {
      this.catchUp(leader, true)
    }
  }

  /** Creatures fit the screen: about half the size on a phone. */
  private get fit(): number {
    return clamp(this.view.width / 1150, 0.5, 1.15)
  }

  /** Everything looks smaller in front of the great fall. */
  private distance(): number {
    const { fall } = this.river.bed
    if (!fall) return this.fit
    const { top, height } = this.view
    const middle = top + height / 2
    const near = rise(fall.top - height * 1.1, fall.top - height * 0.1, middle)
    const past = rise(fall.bottom + height, fall.bottom + height * 0.3, middle)
    return mix(this.fit, Math.min(FAR_AWAY, this.fit), near * past)
  }

  /** The fall is about to come into view: time to go down and meet it. */
  private nearsFall(): boolean {
    const { fall } = this.river.bed
    if (!fall) return false
    const { top, height } = this.view
    const ahead = fall.top - (top + height)
    return ahead < height * 0.55 && top < fall.top
  }

  /**
   * It lets the water take it over the lip, out of sight. The scene begins as
   * soon as the reader can see the foot of the fall.
   */
  private meetFall(at: number): boolean {
    const { leader, view, span } = this
    if (!span) return false
    const { y } = leader.middle
    const isInView = y > view.top - 90 && y < view.top + view.height + 90
    if (isInView && at < 0.03) return false
    if (at * span.travel < -view.height * 0.34) return true
    this.enterScene(clamp(at))
    return true
  }

  private downTheFall() {
    const { leader, river } = this
    const { x, y } = leader.nose
    const middle = river.climbX(y + 90)
    return {
      heading: DOWN - clamp((middle - x) / 260, -0.5, 0.5),
      speed: 560 + Math.max(0, this.pace) * 0.5,
      power: 1.2,
      might: 1.6,
    }
  }

  private fly(seconds: number) {
    const { flight } = this
    const { figure } = flight
    figure.scale = this.airScale
    figure.gaze = this.gaze
    const isRiding = this.finish(seconds)
    const course = isRiding ? null : this.course(seconds)
    if (this.isAir) {
      if (course) flight.step(seconds, course)
      this.weather(seconds)
      figure.eaten = this.eaten
      if (this.beat !== 'away') flight.pose(seconds)
    }
  }

  /** Page pixels for one pixel of the drawing, once it flies. */
  private get airScale() {
    const { width, height } = this.view
    return Math.max(0.1, fitOf(width, height).zoom * AFTERWARDS)
  }

  /** Wind runs along its flanks when it is fast. */
  private weather(seconds: number) {
    const { flight, stage, dice, view } = this
    const fast = rise(620, 1500, flight.speed)
    if (dice() > seconds * 26 * fast) return
    const side = (dice() - 0.5) * 300 * this.fit
    const back = dice() * 520
    const { heading } = flight
    const x = flight.x - Math.cos(heading) * back - Math.sin(heading) * side
    const y = flight.y - Math.sin(heading) * back + Math.cos(heading) * side
    if (y < view.top - 200 || y > view.top + view.height + 200) return
    stage.streak(x, y, heading, mix(70, 230, dice()) * mix(0.6, 1, fast))
  }

  private course(seconds: number): Course {
    if (this.beat === 'return') return this.returning()
    if (this.beat === 'leave') return this.keepOn()
    return this.roaming(seconds)
  }

  /** For the bench: straight to the dragon. */
  showDragon() {
    this.becomeUnseen()
  }

  /** The change is over, or happened while nobody looked. It flies in. */
  private becomeUnseen() {
    this.flight.figure.faded = 0
    this.flight.figure.scale = this.airScale
    this.comeIn()
  }

  // ------------------------------------------------------------------- flight

  private comeIn() {
    const { flight, view, pace, dice, room } = this
    if (this.isPast) {
      this.go('gone')
      return
    }
    const speed = clamp(CRUISE + Math.abs(pace), CRUISE, 2200)
    if (Math.abs(pace) > 60) {
      const isDown = pace > 0
      const y = isDown ? view.top - 170 : view.top + view.height + 170
      const inside = isDown ? 1 : -1
      const spots = Array.from({ length: 9 }, (_, i) => {
        const x = view.width * mix(0.05, 0.95, i / 8)
        const cost = room.along([
          { x, y },
          { x, y: y + inside * view.height * 0.6 },
        ])
        return { x, cost: cost + 0.12 * dice() }
      })
      const [best] = spots.toSorted((a, b) => a.cost - b.cost)
      const x = best?.x ?? view.width / 2
      this.side = x < view.width / 2 ? -1 : 1
      flight.enter(x, y, isDown ? DOWN : UP, speed, 0)
    } else {
      this.side = -this.side
      this.lanes = this.crossing()
      const [from, to] = this.lanes
      if (!(from && to)) return
      const heading = Math.atan2(to.y - from.y, to.x - from.x)
      flight.enter(from.x, from.y, heading, speed, 0)
      this.lanes = this.lanes.slice(1)
    }
    this.eaten = 0
    this.jumped = true
    this.go('fly')
  }

  /**
   * The reader rests: of many ways across the screen, the one with the most
   * empty paper under it.
   */
  private crossing(): readonly Point[] {
    const { view, side, dice, room } = this
    const spot = (u: number, v: number): Point => ({
      x: view.width * (0.5 - side * (u - 0.5)),
      y: view.top + view.height * v,
    })
    let best: readonly Point[] = []
    let least = Number.POSITIVE_INFINITY
    for (let i = 0; i < CROSSINGS; i++) {
      const v = () => mix(0.14, 0.94, dice())
      const start = v()
      const way = [
        spot(-0.16, start),
        spot(0.05, start),
        spot(0.34, v()),
        spot(0.68, v()),
        spot(1, v()),
      ]
      const last = way.at(-1) ?? spot(1, 0.5)
      way.push({ x: last.x - side * view.width * 0.4, y: last.y })
      let bends = 0
      for (let k = 1; k < 4; k++) {
        bends += Math.abs((way[k + 1]?.y ?? 0) - (way[k]?.y ?? 0))
      }
      const cost = room.along(way) + (bends / view.height) * 0.05
      if (cost < least) {
        least = cost
        best = way
      }
    }
    return best
  }

  /** After the change: out at the nearer side, through a gap. */
  private wayOut(): readonly Point[] {
    const { flight, view, room } = this
    const side = Math.cos(flight.heading) >= 0 ? 1 : -1
    const edge = view.width * (0.5 + side * 0.98)
    const ways = Array.from({ length: 9 }, (_, i) => {
      const y = view.top + view.height * mix(0.12, 0.92, i / 8)
      const way = [
        { x: flight.x, y: flight.y },
        { x: view.width * (0.5 + side * 0.46), y },
        { x: edge, y },
      ]
      return { way, cost: room.along(way) }
    })
    const [best] = ways.toSorted((a, b) => a.cost - b.cost)
    return best?.way.slice(1) ?? []
  }

  /** With the reader: long curves, a dive when the page moves. */
  private roaming(seconds: number): Course {
    const { view, flight, pace, ending } = this
    const y = flight.y - view.top
    const { length } = flight.figure
    if (this.beat === 'away') {
      this.awayFor += seconds
      const isWanted = Math.abs(pace) > 60 || this.crumbs.length > 0
      if (isWanted || this.awayFor > REST_SECONDS) this.comeIn()
      return { heading: flight.heading, speed: 300, height: 0 }
    }
    if (this.isLost(y, length)) {
      if (Math.abs(pace) > 900) return this.keepOn()
      if (Math.abs(pace) > 60) this.comeIn()
      else {
        this.awayFor = 0
        this.go('away')
      }
      return this.keepOn()
    }
    if (ending && this.atEnding(ending) && this.age > 0.4) {
      this.go('rush')
      this.way = 0
    }
    const food = this.snapping()
    if (food) return food
    if (Math.abs(pace) > 60 || this.still < 0.9) {
      this.lanes = []
      return this.travelling(y)
    }
    if (this.lanes.length === 0) this.lanes = this.wayOut()
    const [goal, next] = this.lanes
    if (!goal) return this.keepOn()
    const near = Math.hypot(goal.x - flight.x, goal.y - flight.y)
    if (next && near < 150 * this.fit) this.lanes = this.lanes.slice(1)
    return this.through(Math.atan2(goal.y - flight.y, goal.x - flight.x), {
      speed: CRUISE * Math.max(0.7, this.fit),
    })
  }

  /** The reader moves: it dives along, from gap to gap. */
  private travelling(y: number): Course {
    const { view, flight, pace, side } = this
    const x = view.width * (0.5 - side * 0.4)
    if (Math.abs(x - flight.x) < 150 * this.fit) this.side = -side
    const most = 250 + Math.abs(pace) * 0.5
    const vx = clamp((x - flight.x) * 1.2, -most, most)
    const vy = (view.height * 0.5 - y) * 1.3 + pace * 1.12
    const wish = Math.hypot(vx, vy)
    return this.through(Math.atan2(vy, vx), {
      speed: clamp(wish, 330, 2300),
      drive: clamp((wish - flight.speed) * 2.4, -900, 2600),
    })
  }

  /** Bends a wish so it leads through empty paper. */
  private through(
    wish: number,
    { speed, drive }: { speed: number; drive?: number }
  ): Course {
    const { flight, room, fit } = this
    const tight = TIGHT * Math.max(0.6, fit)
    const turn = Math.min(3.6, flight.speed / (118 * tight))
    return {
      heading: room.steer(flight, wish, turn),
      speed,
      height: 0,
      tight,
      ...(drive === undefined ? {} : { drive }),
    }
  }

  /** Food in the air: it turns, comes down on it and snaps. */
  private snapping(): Course | null {
    const { crumbs, flight, view, fit } = this
    let best: Crumb | null = null
    let least = view.width
    for (const crumb of crumbs) {
      if (crumb.isEaten || crumb.age < 0.25) continue
      const far = Math.hypot(crumb.x - flight.x, crumb.y - flight.y)
      if (far < least) {
        least = far
        best = crumb
      }
    }
    if (!best) return null
    if (least < 62 * Math.max(0.6, fit)) {
      best.isEaten = true
      this.bites += 1
      this.stage.splash(best.x, best.y, { count: 12, force: 260, wide: 6 })
      this.stage.ring(best.x, best.y, 1.6)
    }
    return {
      heading: flight.toward(best.x, best.y),
      speed: 620,
      height: 0,
      tight: TIGHT * 0.9,
      jaw: rise(300, 60, least),
      drive: 500,
    }
  }

  private keepOn(): Course {
    return { heading: this.flight.heading, speed: 900, height: 0 }
  }

  /** Nothing of it can be seen any more, or the reader is long gone. */
  private isLost(y: number, length: number): boolean {
    const { view, flight, pace } = this
    const tail = flight.figure.line.at(-1)
    if (!tail || this.age < ENTRANCE_SECONDS) return false
    const high = tail.y - view.top
    const isAbove = y < -90 && high < -50
    const isBelow = y > view.height + 90 && high > view.height + 50
    const isLeft = flight.x < -90 && tail.x < -50
    const isRight = flight.x > view.width + 90 && tail.x > view.width + 50
    const isOutrun = Math.abs(pace) > 700 && (y < -480 || y > view.height + 480)
    return (
      isAbove ||
      isBelow ||
      isLeft ||
      isRight ||
      isOutrun ||
      Math.abs(y - view.height / 2) > view.height + length
    )
  }

  // --------------------------------------------------------------- the ending

  private atEnding({ y }: Words): boolean {
    return (y - this.view.top) / this.view.height < 0.78
  }

  /** The footer's picture comes into view, or the words have left it. */
  private get isPast(): boolean {
    const { ending, view, picture } = this
    if (!ending) return false
    return view.top + view.height > picture + 40 || ending.y < view.top
  }

  /** No time for the loops: straight into the middle of the words. */
  private shortPath(words: Words): Ride {
    const { flight } = this
    const ahead = 120
    return new Ride([
      flight.spot,
      [
        flight.x + Math.cos(flight.heading) * ahead,
        flight.y + Math.sin(flight.heading) * ahead,
        flight.z,
      ],
      [words.x, words.y, 0],
    ])
  }

  /**
   * The last flight, drawn round the words: hard rounded changes of direction,
   * loops that close in, passing in front of the letters and behind them, and
   * then straight into their middle.
   */
  private lastPath(words: Words): Ride {
    const { view, flight, side } = this
    const { width } = view
    const ahead = 150
    const spots: Vec[] = [
      flight.spot,
      [
        flight.x + Math.cos(flight.heading) * ahead,
        flight.y + Math.sin(flight.heading) * ahead,
        flight.z,
      ],
    ]
    const high = Math.max(view.top + 100, words.y - view.height * 0.62)
    const low = words.y - words.height * 0.5 - 40
    /** No turn may be tighter than the body is thick. */
    const bend = Math.max(flight.figure.unit * 2.5, (low - high) / 5)
    for (const [i, reach] of [0.34, -0.33].entries()) {
      const way = Math.sign(reach) * side
      const x = width * (0.5 + side * reach)
      const y = high + i * bend * 2.5
      const near = i % 2 === 0 ? 210 : -60
      spots.push([x, y, near])
      spots.push([x + way * bend * 0.72, y + bend * 0.3, near])
      spots.push([x + way * bend, y + bend, near + 40])
      spots.push([x + way * bend * 0.72, y + bend * 1.7, near + 80])
      spots.push([x, y + bend * 2, near + 80])
    }
    const loops = LOOPS * 2 * Math.PI
    const steps = 22
    for (let i = 0; i <= steps; i++) {
      const share = i / steps
      const turn = LOOP_START + share * loops
      const near = 1 - share ** 1.5
      const wide =
        Math.min(width * 0.46, words.width / 2 + 120) * mix(0.34, 1, near)
      const tall = (words.height / 2 + 100) * mix(0.66, 1, near)
      spots.push([
        words.x + side * Math.cos(turn) * wide,
        words.y + Math.sin(turn) * tall,
        Math.sin(turn) * 170 + share * 220,
      ])
    }
    const top = spots.at(-1) ?? [words.x, words.y, 0]
    const half = (words.y - top[1]) / 2
    for (let i = 1; i <= 6; i++) {
      const turn = (i / 6 - 0.5) * Math.PI
      spots.push([
        words.x + side * Math.cos(turn) * half,
        words.y - half + Math.sin(turn) * half,
        top[2] * (1 - i / 6),
      ])
    }
    return new Ride(spots, flight.figure.unit * 2.1)
  }

  /** True while the last flight lasts. */
  private finish(seconds: number): boolean {
    const { beat, ending, flight, stage, view } = this
    const fit = Math.min(1, this.fit)
    if (beat !== 'rush' && beat !== 'circle' && beat !== 'dive') return false
    if (!ending) {
      this.go('fly')
      return false
    }
    if (beat === 'rush' && this.age <= seconds * 1.01) {
      this.side = flight.x < view.width / 2 ? 1 : -1
      this.shot = this.lastPath(ending)
      this.isHurried = false
      flight.mount()
    }
    if (this.isPast && !this.isHurried && beat !== 'dive') {
      this.isHurried = true
      this.shot = this.shortPath(ending)
      flight.mount()
    }
    const { shot } = this
    if (!shot) return false
    const way = flight.follow(seconds, shot, {
      top: 0,
      speed: this.isHurried ? 2600 : mix(1700, 2500, clamp(this.way)),
      jaw: beat === 'dive' ? 0.7 : 0.35,
      agile: 13,
    })
    this.way = way
    if (beat === 'rush' && way > 0.44) this.go('circle')
    if (beat === 'circle' && way >= 1) {
      this.go('dive')
      stage.splash(ending.x, ending.y, {
        count: 90,
        force: 780 * fit,
        wide: 6.3,
        size: 1.7 * fit,
      })
      stage.splash(ending.x, ending.y, {
        count: 34,
        force: 1050 * fit,
        wide: 6.3,
        size: 3.4 * fit,
      })
      for (let i = 0; i < 13; i++) {
        const turn = (i / 13) * 6.28 + this.dice()
        const far = (60 + 150 * this.dice()) * fit
        stage.ink(
          ending.x + Math.cos(turn) * far * 1.5,
          ending.y + Math.sin(turn) * far * 0.8,
          (54 + 70 * this.dice()) * fit,
          0.9
        )
      }
      stage.ink(ending.x, ending.y, 170 * fit, 1.3)
      stage.ring(ending.x, ending.y, 5)
    }
    if (this.beat === 'dive') {
      const length = flight.figure.length * (this.isHurried ? 0.55 : 1)
      this.eaten = clamp(((way - 1) * shot.length) / length, 0.001, 1)
      const turn = this.dice() * 6.28
      stage.ink(
        ending.x + Math.cos(turn) * ending.width * 0.3 * this.dice(),
        ending.y + Math.sin(turn) * ending.height * 0.8 * this.dice(),
        90 * fit,
        0.42 * fit * (1 - this.eaten * 0.7)
      )
      if (this.eaten >= 1) {
        this.way = 0
        this.go('gone')
      }
    }
    return true
  }

  private watchForReturn() {
    const { ending, view, flight, stage } = this
    if (!ending) return
    const at = (ending.y - view.top) / view.height
    if (at < 0.86 && !(this.pace < -120 && at > 0.6)) return
    const from = {
      x: ending.x,
      y: Math.min(ending.y, view.top + view.height * 0.95),
    }
    const line = [0, 1, 2].map((i) => ({
      x: from.x,
      y: from.y + i * 6,
      z: 0,
      roll: -1.32,
    }))
    flight.begin(line, UP + 0.3, 900)
    flight.shown = 12
    this.eaten = 0
    flight.figure.faded = 0
    flight.figure.scale = this.airScale
    flight.figure.settle()
    this.jumped = true
    stage.ink(from.x, from.y, 170, 0.9)
    stage.splash(from.x, from.y, {
      count: 40,
      force: 560,
      wide: 2.4,
      size: 1.4,
    })
    this.go('return')
  }

  private returning(): Course {
    const { view, flight } = this
    if (this.age > 1.8) {
      this.side = 1
      this.lanes = this.wayOut()
      this.go('fly')
    }
    return {
      heading: flight.toward(view.width * 0.66, view.top + view.height * 0.2),
      speed: 900,
      height: 120,
      drive: 900,
    }
  }

  // --------------------------------------------------------------- the others

  /** Outrun fish leave, and come in again from the edge, nose first. */
  private catchUp(fish: Swimmer, isLeader: boolean) {
    const { river, dice } = this
    const { view, pace } = this.waters()
    const isCut = view.height < this.view.height
    const flow = { x: 0, y: 0 }
    const { length } = fish
    const x = view.width * mix(0.12, 0.88, dice())
    if (isLeader) {
      if (Math.abs(pace) > 900) return
      const down = pace > -30
      const y = down ? view.top - 60 : view.top + view.height + 60
      river.flowAt(x, y, flow)
      const speed = clamp(Math.abs(pace) + length * 1.5, length, length * 2.6)
      fish.place(x, y, down ? DOWN : UP, speed, flow)
    } else if (Math.abs(pace) > 60 && !isCut) {
      const down = pace > 0
      const y = down
        ? view.top + view.height + mix(40, 420, dice())
        : view.top - length - mix(40, 320, dice())
      river.flowAt(x, y, flow)
      fish.place(
        x,
        y,
        UP + (dice() - 0.5) * 0.5,
        Math.hypot(flow.x, flow.y) + 60,
        flow
      )
    } else {
      const left = dice() < 0.5
      const y = view.top + view.height * mix(0.35, 0.85, dice())
      const px = left ? -30 : view.width + 30
      river.flowAt(px, y, flow)
      fish.place(px, y, left ? -0.35 : Math.PI + 0.35, length * 0.9, flow)
    }
    this.jumped = true
  }

  /** One or two at the quiet top, more in the river, few after the fall. */
  private wanted(): number {
    const { view, most, river } = this
    const { fall } = river.bed
    if (most === 0) return 0
    if (this.beat === 'scene') return this.at < 0.22 ? Math.min(2, most) : 0
    if (this.isDragon && fall && view.top > fall.top) {
      const { ending } = this
      const isAtEnd = ending && view.top + view.height > ending.y - 300
      return isAtEnd ? Math.min(2, most) : 0
    }
    if (this.isAir) return 1
    if (view.top < view.height * 0.7) return 1
    if (
      fall &&
      view.top + view.height > fall.top - 200 &&
      view.top < fall.bottom
    ) {
      return Math.min(2, most)
    }
    return most
  }

  private stock(isStart: boolean) {
    const { others, view, dice, river } = this
    const wanted = this.wanted()
    if (others.length < wanted) {
      this.spawned += 1
      const fish = new Swimmer(characterOf(5, this.spawned), {
        x: mix(0.12, 0.88, dice()),
        y: mix(0.25, 0.82, dice()),
      })
      fish.figure.scale = this.distance()
      others.push(fish)
      if (isStart) {
        const flow = { x: 0, y: 0 }
        const x = view.width * 0.16
        const y = view.top + view.height * 0.7
        river.flowAt(x, y, flow)
        fish.place(x, y, UP + 0.6, fish.length * 0.5, flow)
        this.jumped = true
      } else this.catchUp(fish, false)
    }
    const pool = this.pool()
    for (const [i, fish] of others.entries()) {
      fish.isTired = i >= wanted
      if (fish.outOfView(TICK, pool) < 0.4) continue
      if (i >= wanted) {
        others.splice(i, 1)
        break
      }
      this.catchUp(fish, false)
    }
  }

  /** For the bench and the logs. */
  get facts() {
    const { beat, isAir, flight, leader, bites, at, scene } = this
    if (beat === 'scene') {
      const { x, y } = scene.nose
      return { beat, bites, at, x, y, heading: 0, vx: 0, vy: 0 }
    }
    if (isAir) {
      return {
        beat,
        bites,
        x: flight.x,
        y: flight.y,
        heading: flight.heading,
        vx: Math.cos(flight.heading) * flight.speed,
        vy: Math.sin(flight.heading) * flight.speed,
      }
    }
    const { through } = leader.body
    return {
      beat,
      bites,
      ...leader.nose,
      heading: leader.heading,
      vx: through.x,
      vy: through.y,
      off: turnBetween(leader.heading, Math.atan2(through.y, through.x)),
    }
  }
}

const AIR: ReadonlySet<Beat> = new Set([
  'fly',
  'away',
  'leave',
  'rush',
  'circle',
  'dive',
  'return',
])

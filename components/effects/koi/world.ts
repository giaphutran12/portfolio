import { DRAGON, KOI } from './beast/growth'
import { type Beast, fitOf, makeBeast, Scene } from './beast/scene'
import { riddenAt } from './beast/story'
import { Brushwork } from './brushwork'
import { Dive, Lag, SLIP } from './dive'
import { Feeding } from './feeding'
import { type Course, DIVE_TURN, Flight, JAWS_CLOSE } from './flight'
import { roundWay } from './homeward'
import { clamp, mix, type Point, rise, turnBetween } from './numbers'
import { type Dice, makeDice } from './random'
import { Ride } from './ride'
import { River } from './river'
import { Room, type View } from './room'
import type { Vec } from './sculpt/clay'
import {
  type Character,
  type Crumb,
  characterOf,
  type Pool,
  type Rush,
  Swimmer,
} from './swimmer'
import type { Box } from './words'

const PART = 1 / 120
export const TICK = 1 / 60
const MOST_CRUMBS = 9
/** Its size over the page, against its size in the finished pose. */
const AFTERWARDS = 0.31
const CRUISE = 330
/** One unit of its body on a desktop, where its feeding was tuned. */
const DESKTOP_UNIT = 38.5
/** How quickly the picture follows the scroll, a second. */
const FOLLOWING = 9
/** And how much of the story may pass in a second, however fast one scrolls. */
const FASTEST_STORY = 0.85
/** The least of the story in a tick, for one who is late. */
const LATE_STEP = 0.012
/** So many windows before the fall the koi gets ready for it. */
const APPROACH = 1.3
/** The dragon moves along with the window by this share. */
const GRIP = 0.985
/** It may lag behind the window by this share of its height, never more. */
const SLACK = { water: 0.15, air: 0.16 } as const
/** Pixels between its face and the edge of the window, whatever happens. */
const MARGIN = 44
/** At rest it wanders on its own, and only the neck is held, this far in. */
const LOOSE = 6
/** Quickest way home, in pixels a second. */
const FASTEST_HOME = 4900
/** On this share of the way home it comes down to the depth of the rail. */
const SINKS = 0.55
/** Its turns on the way home, against the tightest bend of a dive. */
const HOMEWARD = 1.7
/** Seconds without scrolling, after which it is at rest. */
const RESTS = 1.5
/** The same for the koi and the sides of the window, which are softer. */
const LED = 12
/** Quickest it is pushed back in from there, in pixels a tick. */
const PUSH = 60
/** In the water, going up: from here on down the window takes it along. */
const TAKEN_ALONG = [0.62, 0.8] as const
/** The same on a page that climbs, where up is the way of the whole story. */
const CLIMBS_ALONG = [0.4, 0.56] as const
/** The koi heeds no faster water than this, or it would swim off the top. */
const HEEDS = 1300
/** Farthest the head goes in a tick of the story, in pixels of the window. */
const STRIDE = 86
/** Most of its way onto the rail that it makes in one tick. */
const JOINING = 0.029
/** The same after the reader jumped somewhere else, not scrolled. */
const LEAP = 170
/**
 * More than this in one tick is no wheel but a link or a reload: so many windows
 * and at least so many pixels. The first tick of a hard flick is 1100 px.
 */
const JUMP = 3
const LEAST_JUMP = 2800
/** Most the koi changes its size in one tick. */
const GROWS = 0.04
/** It dives as fast as the reader goes, but never slower than this. */
const LEAST_DIVE = 330
/** Seconds out of the window, after which it comes in from the edge again. */
const MOST_UNSEEN = 0.1
const GOALS = 36
/** The jaws close on what is so near to the teeth, in units of the head. */
const BITES = 0.42
/** So far into the story he is a dragon, and wants what dragons eat. */
const GROWN = 0.5
/** Fastest he is lifted off the people of a picture, pixels a second. */
const LIFTS = 260
/** The bar of the page lies over the top of the window. */
const HEADER = 60
const UP = -Math.PI / 2
const DOWN = Math.PI / 2

const level = ([x, y]: Vec): Vec => [x, y, 0]

/** What the one animal is doing. In `scene` the scroll moves it. */
export type Beat = 'swim' | 'scene' | 'fly' | 'home'

/** Where the page holds still for the scene, in page pixels. */
export interface Span {
  start: number
  /** How far the reader scrolls while it holds still. */
  travel: number
}

/** What the world asks of the painter: thrown water, ink, rings. */
/** A piece of food for the painter. */
export interface Morsel extends Point {
  size: number
  seed: number
  kind: Crumb['kind']
}

export interface Stage {
  splash: (
    x: number,
    y: number,
    plan: {
      count: number
      force: number
      wide?: number
      up?: number
      size?: number
    }
  ) => void
  ring: (x: number, y: number, force: number) => void
  /** A stroke of wind. */
  streak: (x: number, y: number, way: number, reach: number) => void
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
const AT_REST = { x: 0.62, y: 0.6 } as const

/**
 * The whole story, with no page and no screen in it, so it can be tested. All
 * heights are heights in the water: while the fall holds still the page runs
 * on and the water does not, so `wet` turns one into the other.
 */
export class World {
  readonly river = new River()
  /** Where the page is empty. */
  readonly room = new Room()
  /** The one animal. It is never exchanged for another. */
  readonly leader: Swimmer
  readonly scene: Scene
  readonly flight: Flight
  readonly feeding = new Feeding()
  others: Swimmer[] = []
  crumbs: Crumb[] = []
  view: View
  span: Span | null = null
  /** How much of the scene is behind the reader, 0 to 1, smoothed. */
  at = 0
  /** How fast the reader moves down the page, smoothed. */
  pace = 0
  rush: Rush | null = null
  beat: Beat = 'swim'
  /** Seconds in this beat. */
  age = 0
  bites = 0
  /** Where the reader points, on the page, or null. */
  gaze: Point | null = null
  /** The last words of the page. It flies hard round them, and over them. */
  words: Point | null = null
  /** The people of the last picture, in the water. */
  people: Box | null = null
  /** The picture at the end of the page. It keeps above that. */
  floor = Number.POSITIVE_INFINITY
  most: number
  clock = 0
  /** How far the water moved with the reader in this tick. */
  carried = 0
  /** Whether the page runs so fast that the dragon dives along with it. */
  readonly dive = new Dive()
  /** How far the window moved in this tick, in the water. */
  private moved = 0
  private readonly water = new Lag()
  private readonly air = new Lag()
  /** How fast the head moves through the window in a dive, pixels a second. */
  private glide = 0
  private wasDiving = false
  /** The reader jumped instead of scrolling, so the story has to leap. */
  private isLeaping = false
  /** It jumped in this very tick. */
  private hasLeapt = false
  private stage: Stage
  private dice: Dice
  private spawned = 0
  private jumped = false
  private still = 0
  private goal: Point | null = null
  private goalAge = 0
  /** The designed way of the flight home. */
  ride: Ride | null = null
  homeNear: readonly number[] = []
  /** The share of the ride after which it is on the rail. */
  private homeFrom = 0
  /** How near it was when it set out for home. */
  private nearAtStart = 1
  private readonly fullLength: number

  constructor(
    view: View,
    stage: Stage,
    {
      seed = 1,
      most = 3,
      beast = makeBeast(),
    }: { seed?: number; most?: number; beast?: Beast } = {}
  ) {
    this.view = view
    this.stage = stage
    this.most = most
    this.dice = makeDice(seed)
    const { rail, seats, legs } = beast
    this.fullLength = rail.length
    this.leader = new Swimmer(LEADER, { ...AT_REST }, { legs, seats })
    this.scene = new Scene(rail, this.leader.figure)
    this.flight = new Flight(this.leader.figure)
  }

  // ------------------------------------------------------------ page and water

  /** From a height on the page to a height in the water. */
  wet(y: number): number {
    const { span } = this
    return span ? y - clamp(y - span.start, 0, span.travel) : y
  }

  /** Share of the scene at a scroll, below 0 before and above 1 after it. */
  private sceneAt(scroll: number): number {
    const { span } = this
    return span ? (scroll - span.start) / span.travel : Number.NEGATIVE_INFINITY
  }

  /** The reader comes to the fall from below, up the page. */
  private get climbs(): boolean {
    return (this.span?.travel ?? 0) < 0
  }

  /** Called once the river is laid and the screen is known. */
  start(scroll = this.view.top) {
    const { view, leader, river } = this
    view.top = this.wet(scroll)
    const at = this.sceneAt(scroll)
    if (at >= 1) {
      this.flyIn()
      return
    }
    const flow = { x: 0, y: 0 }
    leader.figure.scale = this.koiScale()
    const x = view.width * 0.74
    const y = view.top + view.height * 0.78
    river.flowAt(x, y, flow)
    leader.place(x, y, UP + 0.4, leader.length * 0.6, flow)
    for (let i = 0; i < 8; i++) leader.step(PART, this.pool())
    leader.pose(TICK)
    if (at >= 0) this.enterScene(clamp(at))
    this.stock(true)
  }

  /** True when the animal flies over the page. */
  get isAir() {
    return this.beat === 'fly' || this.beat === 'home'
  }

  /** True once when a body was put down somewhere else, out of view. */
  takeJump() {
    const was = this.jumped
    this.jumped = false
    return was
  }

  private go(beat: Beat) {
    if (beat !== 'fly') this.wasDiving = false
    this.beat = beat
    this.age = 0
  }

  /** `y` is a height in the water. */
  feed(x: number, y: number) {
    if (y > this.floor) return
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
      kind:
        this.isAir || (this.beat === 'scene' && this.at > GROWN)
          ? 'pearl'
          : 'grain',
    })
    this.stage.splash(x, y, { count: 5, force: 130, wide: 3 })
    this.stage.ring(x, y, 1)
  }

  /** One sixtieth of a second. `scroll` is where the reader is now. */
  tick(scroll: number) {
    const { view } = this
    const top = this.wet(scroll)
    const scrolled = top - view.top
    view.top = top
    const isJump = Math.abs(scrolled) > Math.max(LEAST_JUMP, view.height * JUMP)
    this.moved = scrolled
    this.hasLeapt = isJump
    this.dive.sense(isJump ? 0 : scrolled, TICK)
    if (this.beat !== 'scene') this.isLeaping = false
    else if (isJump) this.isLeaping = true
    const pace = isJump ? 0 : scrolled / TICK
    this.pace += (pace - this.pace) * 0.13
    if (Math.abs(this.pace) < 1) this.pace = 0
    this.still = Math.abs(this.pace) > 40 ? 0 : this.still + TICK
    this.clock += TICK
    this.age += TICK
    if (this.rush) this.rush.speed *= 0.82
    /** Scrolling down is the river running faster. Everything in it goes along. */
    const isSwimming = this.beat === 'swim'
    const flood = isSwimming && !isJump ? Math.max(0, scrolled) : 0
    this.carried = this.water.follow(flood, view.height * SLACK.water)
    if (!isSwimming || scrolled < 0) {
      this.water.settle(0)
      this.carried = 0
    }

    this.moveCrumbs()
    this.stock(false)
    this.lead(scroll)
    this.chew()
    const pool = this.pool()
    for (const fish of this.others) {
      fish.figure.scale = this.fit
      fish.carry(this.carried + this.sweep(fish))
      for (let i = 0; i < 2; i++) fish.step(PART, pool)
      fish.pose(TICK)
      if (fish.ate) this.bite(fish, fish.ate)
    }
  }

  /** Only one koi climbs the fall. The water takes the others down with it. */
  private sweep(fish: Swimmer): number {
    fish.swept = fish.isTired && this.nearness > 0 ? fish.swept + TICK : 0
    const speed = Math.min(1.5, fish.swept * 1.7) * this.view.height
    return speed * TICK
  }

  private pool(): Pool {
    const { leader, river, crumbs, rush, view, pace } = this
    const isSwimming = this.beat === 'swim'
    return {
      river,
      view,
      pace: clamp(pace, -HEEDS, HEEDS),
      crumbs,
      rush,
      fish: isSwimming ? [leader, ...this.others] : this.others,
      shadow: null,
    }
  }

  private moveCrumbs() {
    const { view } = this
    const flow = { x: 0, y: 0 }
    const slow = this.isAir ? 0 : 0.5
    for (const crumb of this.crumbs) {
      crumb.age += TICK
      this.river.flowAt(crumb.x, crumb.y, flow)
      crumb.vx += (flow.x * slow - crumb.vx) * TICK * 1.6
      crumb.vy += (26 + flow.y * slow - crumb.vy) * TICK * 1.6
      crumb.x += crumb.vx * TICK
      crumb.y += crumb.vy * TICK + this.carried
    }
    const low = view.top + view.height * 1.15
    this.crumbs = this.crumbs.filter(
      ({ isEaten, y, age }) => !isEaten && y < low && age < 20
    )
  }

  private bite(fish: Swimmer, crumb: Crumb) {
    this.bites += 1
    fish.ate = null
    this.stage.splash(crumb.x, crumb.y, { count: 9, force: 210, wide: 6 })
    this.stage.ring(crumb.x, crumb.y, 1.6)
  }

  private lead(scroll: number) {
    if (this.beat === 'swim') this.swim(scroll)
    else if (this.beat === 'scene') this.playScene(scroll)
    else this.fly(scroll)
  }

  // ------------------------------------------------------------- in the water

  /** Creatures fit the screen: about half the size on a phone. */
  private get fit(): number {
    return clamp(this.view.width / 1150, 0.5, 1.15)
  }

  /** How near the fall is, 0 far away to 1 right here. */
  private get nearness(): number {
    const { span, view } = this
    if (!span) return 0
    const left = Math.abs(span.start - view.top) / view.height
    return rise(APPROACH, 0.12, left)
  }

  /** It comes closer to the eye on the way to the fall. */
  private koiScale(): number {
    const { scale } = this.scene.start
    return this.fit * (scale / this.fit) ** this.nearness
  }

  private swim(scroll: number) {
    const { leader, view } = this
    const at = this.sceneAt(scroll)
    if (at > 1) {
      this.flyIn()
      return
    }
    const { figure } = leader
    figure.growth = KOI
    /** After a flick away from the fall it would shrink all at once. */
    figure.scale = clamp(
      this.koiScale(),
      figure.scale * (1 - GROWS),
      figure.scale * (1 + GROWS)
    )
    const { nearness } = this
    const { x, y } = this.scene.start
    leader.station.x = mix(AT_REST.x, x / view.width, nearness)
    leader.station.y = mix(AT_REST.y, y / view.height, nearness)
    leader.carry(this.carried + this.takenAlong())
    const pool = this.pool()
    if (leader.outOfView(TICK, pool) > 0.2) this.catchUp(leader)
    for (let i = 0; i < 2; i++) leader.step(PART, pool)
    this.keepKoiIn()
    leader.pose(TICK)
    if (leader.ate) this.bite(leader, leader.ate)
    if (at >= 0) this.enterScene(this.isOutOfSight() ? clamp(at) : 0)
  }

  /**
   * The reader goes back up. The koi swims after the window by itself, and the
   * lower it has fallen in it, the more the window takes it along.
   */
  private takenAlong(): number {
    const { leader, view, moved } = this
    if (moved >= 0 || this.hasLeapt) return 0
    const [from, to] = this.climbs ? CLIMBS_ALONG : TAKEN_ALONG
    const parts = Math.ceil(-moved / 12)
    const part = -moved / parts
    let y = (leader.nose.y - (view.top - moved)) / view.height
    let along = 0
    for (let i = 0; i < parts; i++) {
      const share = rise(from, to, y)
      along -= part * share
      y += (part * (1 - share)) / view.height
    }
    return Math.min(along, moved + SLIP)
  }

  /** It never swims out of the window by itself: near an edge it is held. */
  private keepKoiIn() {
    const { leader, view } = this
    const { x, y } = leader.nose
    /** To the side it wanders a little farther, and is led back softly. */
    const aside = clamp(x, LED, view.width - LED) - x
    const wide = this.still < RESTS ? clamp(x, MARGIN, view.width - MARGIN) : x
    const across = clamp((aside || wide - x) * 0.25, -LED, LED)
    if (across !== 0) {
      leader.body.shift(across, 0)
      leader.figure.shift(across, 0)
    }
    const high = view.top + HEADER + MARGIN
    /** It swims nose up, so its neck is the lower end of the head. */
    const skull = this.still < RESTS ? leader.length * leader.skull : 0
    const low = view.top + view.height - MARGIN - skull
    const off = clamp(y, high, low) - y
    if (off !== 0 && Math.abs(off) < view.height * 0.5) {
      leader.carry(clamp(off, -PUSH, PUSH))
    }
  }

  /** An outrun fish comes in again from below, nose up, against the water. */
  private catchUp(fish: Swimmer) {
    const { river, dice, view } = this
    const flow = { x: 0, y: 0 }
    const isLeader = fish === this.leader
    const x = isLeader
      ? fish.station.x * view.width
      : view.width * mix(0.12, 0.88, dice())
    const y = view.top + view.height + (isLeader ? 30 : mix(40, 300, dice()))
    river.flowAt(x, y, flow)
    const lean = (dice() - 0.5) * 0.3
    fish.place(x, y, UP + lean, flow.y + fish.length * 1.3, flow)
    this.jumped = true
  }

  // ---------------------------------------------------------------- the scene

  private enterScene(at: number) {
    /** After a jump of the reader it is there already, not on its way. */
    const isFar = this.isOutOfSight()
    this.at = at
    this.scene.take(at, this.view.top, isFar)
    if (isFar) this.jumped = true
    this.go('scene')
  }

  /** The scroll moves it, and nothing else: on, back, or not at all. */
  private playScene(scroll: number) {
    const { scene, view, leader, stage, dice, gaze } = this
    const at = this.sceneAt(scroll)
    const goal = clamp(at)
    const step = (goal - this.at) * (1 - Math.exp(-TICK * FOLLOWING))
    /** The reader has gone on without it: it hurries, behind the words. */
    this.isLate = at > 1.02 || at < -0.02
    const most = FASTEST_STORY * TICK * (this.isLate ? 2.6 : 1)
    /** No soft arrival for somebody who is late. */
    const left = goal - this.at
    const least = this.isLate ? Math.min(Math.abs(left), LATE_STEP) : 0
    const wanted = Math.sign(left) * Math.max(Math.abs(step), least)
    this.at += this.inStride(clamp(wanted, -most, most))
    if (Math.abs(goal - this.at) < 1e-5) this.at = goal
    if (Math.abs(goal - this.at) < 0.01) this.isLeaping = false
    const look = gaze
      ? {
          x: clamp((gaze.x / view.width) * 2 - 1, -1, 1),
          y: clamp(1 - ((gaze.y - view.top) / view.height) * 2, -1, 1),
        }
      : { x: 0, y: 0 }
    scene.pose(this.at, TICK, { top: view.top, look })
    if (at < 0 && this.at < 0.004) {
      leader.takeOver(leader.length * 1.1)
      leader.figure.growth = KOI
      this.go('swim')
      return
    }
    if (at >= 1 && this.at > 0.995) {
      this.takeOff()
      return
    }
    if (this.at > 0.42) return
    const [x, y] = leader.figure.head.frame.at
    const wet = rise(0.42, 0.3, this.at)
    if (dice() < TICK * 26 * wet) {
      const side = dice() < 0.5 ? -1 : 1
      stage.splash(x + side * leader.figure.unit * 0.3, y, {
        count: 1.6,
        force: 210,
        wide: 0.8,
        up: Math.PI / 2 - side * mix(0.4, 1.3, dice()),
        size: 0.8,
      })
    }
    if (this.eatHere({ x, y }, leader.figure.unit * 1.4)) {
      stage.splash(x, y, { count: 9, force: 210, wide: 6 })
      stage.ring(x, y, 1.6)
    }
  }

  /** Where the story has the head at a moment, in pixels of the window. */
  private headAt(at: number): Point {
    const { scene } = this
    const { rail, place, window: size } = scene
    const shot = scene.shotAt(at)
    rail.read(riddenAt(rail, at), place)
    return {
      x: (place.x - shot.x) * shot.zoom + size.width / 2,
      y: (place.y - shot.y) * shot.zoom + size.height / 2,
    }
  }

  /** So much of a step in the story that the head does not leap. */
  private inStride(step: number): number {
    /** While it still comes onto the rail, that moves the head as well. */
    const joins = this.scene.headOff * JOINING
    const most = this.isLeaping ? LEAP : Math.max(STRIDE / 3, STRIDE - joins)
    const from = this.headAt(this.at)
    let share = 1
    for (let round = 0; round < 16; round++) {
      const to = this.headAt(this.at + step * share)
      const far = Math.hypot(to.x - from.x, to.y - from.y)
      if (far <= most) break
      share *= (most / far) * 0.98
    }
    return step * share
  }

  /** Food as it is drawn: what floats about, and what is between its jaws. */
  get food(): Morsel[] {
    const { crumbs, mouthful, leader, fit } = this
    const pearl = Math.max(9, leader.figure.unit * 0.3)
    const seen = crumbs.filter(({ isEaten }) => !isEaten)
    if (mouthful) seen.push(mouthful)
    return seen.map((crumb) => ({
      x: crumb.x,
      y: crumb.y,
      seed: crumb.seed,
      kind: crumb.kind,
      size:
        (crumb.kind === 'pearl' ? pearl : 5 * Math.max(0.8, fit)) *
        (crumb === mouthful ? 1 : rise(0, 0.22, crumb.age)),
    }))
  }

  private eatHere({ x, y }: Point, reach: number): boolean {
    let hasEaten = false
    for (const crumb of this.crumbs) {
      if (crumb.isEaten || Math.hypot(crumb.x - x, crumb.y - y) > reach)
        continue
      crumb.isEaten = true
      hasEaten = true
      this.bites += 1
      this.mouthful = { ...crumb, age: 0 }
    }
    return hasEaten
  }

  /** What lies between its jaws, until they have closed over it. */
  mouthful: Crumb | null = null

  private chew() {
    const { mouthful, flight } = this
    if (!mouthful) return
    if (!this.isAir) {
      this.mouthful = null
      return
    }
    mouthful.age += TICK
    const { x, y } = flight.maw
    const share = clamp((mouthful.age / JAWS_CLOSE) * 1.8) ** 0.7
    mouthful.x = mix(mouthful.x, x, share)
    mouthful.y = mix(mouthful.y, y, share)
    if (mouthful.age < JAWS_CLOSE) return
    this.stage.splash(x, y, { count: 12, force: 260, wide: 6 })
    this.stage.ring(x, y, 1.6)
    this.mouthful = null
  }

  // ------------------------------------------------------------------- flight

  /** Page pixels for one unit of the body, once it flies, as `Figure.scale`. */
  private get airScale() {
    const { width, height } = this.view
    const unit = Math.max(21, 238 * fitOf(width, height) * AFTERWARDS)
    return unit / (60 * LEADER.size)
  }

  private takeOff() {
    this.flight.begin(Math.max(420, CRUISE * this.fit))
    this.flight.isHoming = false
    this.flight.isOnRail = false
    this.flight.nearNow = 1
    this.goal = null
    this.isLate = false
    this.go('fly')
  }

  /** The reader jumped past the fall, or left it behind. It comes in flying. */
  private flyIn() {
    const { flight, view, leader, pace, room, dice } = this
    const { figure } = leader
    figure.growth = { ...DRAGON, length: this.fullLength }
    figure.scale = this.airScale
    const isUp = pace < (this.climbs ? 60 : -60)
    const y = isUp ? view.top + view.height + 40 : view.top - 40
    const inside = isUp ? -1 : 1
    const spots = Array.from({ length: 9 }, (_, i) => {
      const x = view.width * mix(0.1, 0.9, i / 8)
      const cost = room.along([
        { x, y },
        { x, y: y + inside * view.height * 0.5 },
      ])
      return { x, cost: cost + 0.12 * dice() }
    })
    const [best] = spots.toSorted((a, b) => a.cost - b.cost)
    const x = best?.x ?? view.width / 2
    const lean = x < view.width / 2 ? 0.35 : -0.35
    const heading = isUp ? UP + lean : DOWN - lean
    flight.enter(x, y, heading, Math.max(620, CRUISE))
    flight.isHoming = false
    flight.isOnRail = false
    flight.nearNow = 1
    this.goal = null
    this.jumped = true
    /** It needs a moment to come in from the edge. */
    this.unseen = -1
    this.isEntering = true
    this.go('fly')
  }

  private fly(scroll: number) {
    const { flight, leader, view } = this
    const { figure } = leader
    const at = this.sceneAt(scroll)
    const wasHome = this.beat === 'home'
    if (at < 1 && !wasHome) {
      /** The way home is laid in the window as it is now. */
      this.follow(this.moved)
      this.goHome()
    }
    if (at >= 1 && this.beat === 'home') this.takeOffAgain()
    figure.growth = { ...DRAGON, length: this.fullLength }
    if (this.beat === 'fly') {
      figure.scale += (this.airScale - figure.scale) * 0.009
    }

    this.leader.figure.air.over(view)
    if (this.beat === 'home') {
      if (wasHome && this.moved !== 0) {
        flight.shift(0, this.moved)
        this.ride?.shift(0, this.moved)
      }
      if (at < 0 && this.isOutOfSight()) {
        this.backToKoi()
        return
      }
      if (this.flyHome(at)) return
    } else {
      if (this.dive.isOn) this.plunge()
      else if (this.dive.braking > 0) this.brake()
      else this.cruise()
      this.keepIn()
    }
    flight.pose(TICK)
    if (this.beat === 'fly') this.findAgain()
    this.wind(view)
  }

  /** Only when the window itself changed can it be out of it for long. */
  private findAgain() {
    this.unseen = this.isOutOfSight() ? this.unseen + TICK : 0
    if (this.unseen <= MOST_UNSEEN) return
    this.flyIn()
    this.flight.pose(TICK)
  }

  /** The usual flight: over the page, softly along with the window. */
  private cruise() {
    const { flight, view, air, moved } = this
    if (this.wasDiving) {
      this.wasDiving = false
      this.pace = moved / TICK
      air.settle(moved)
    }
    const along = this.hasLeapt
      ? moved
      : air.follow(moved, view.height * SLACK.air) * GRIP
    this.follow(along)
    flight.step(TICK, this.roam())
    this.clearPeople()
  }

  /**
   * On a tall window the people stand right across it. His head keeps off them,
   * but a body that has just come in can still hang there. It is lifted off.
   */
  private clearPeople() {
    const { flight, leader, people, view } = this
    let over = 0
    if (people && people.width > view.width * 0.9) {
      const low = Math.min(view.top + view.height, people.top + people.height)
      for (const { x, y } of leader.figure.line) {
        if (x > 0 && x < view.width && y > view.top && y < low) {
          over = Math.max(over, y - people.top)
        }
      }
    }
    const room = flight.y - view.top - HEADER - MARGIN
    const wanted = clamp(Math.min(over, room) * 2.4, 0, LIFTS)
    this.lifting += (wanted - this.lifting) * TICK * 5
    if (this.lifting > 0.5) this.follow(-this.lifting * TICK)
  }

  /** How fast he is lifted off the people right now, pixels a second. */
  private lifting = 0

  /** It moves with the window, and so does the place it is on its way to. */
  private follow(along: number) {
    if (along === 0) return
    this.flight.shift(0, along)
    if (this.goal) this.goal.y += along
  }

  /**
   * The page runs fast, and the dragon with it: head first, straight up or
   * straight down, the way the reader goes. It lives in the window now. The head flies as fast as the page runs
   * and the air takes the body back by the same amount, so the head stays where
   * it can be seen and the body streams out straight behind it.
   */
  private plunge() {
    const { dive, flight, view, moved } = this
    const { way, power } = dive
    if (!this.wasDiving) {
      this.wasDiving = true
      this.glide = Math.sin(flight.heading) * way * flight.speed
    }
    const ahead = clamp(Math.sin(flight.heading) * way)
    const inward = flight.x < view.width / 2 ? 1 : -1
    flight.plunge(TICK, {
      heading: way * DOWN,
      speed: mix(
        flight.tightest * DIVE_TURN,
        Math.max(dive.speed, LEAST_DIVE),
        ahead ** 12
      ),
      nimble: DIVE_TURN,
      keen: 14,
      eager: 28,
      stretch: mix(0.45, 1, power),
      side: Math.sin(flight.heading) > 0 ? -inward : inward,
      jaw: 0.25,
    })
    this.follow(moved)
    const fast = Math.sin(flight.heading) * way * flight.speed
    /** Where it would be if the air took back all of this tick. */
    const place = flight.y - way * Math.max(0, fast) * TICK
    const left = (view.top + dive.placeIn(view.height) - place) * way
    this.glide += (clamp(left * 9, -500, 3600) - this.glide) * 0.5
    const slip = Math.max(0, fast - this.glide) * TICK
    if (slip > 0) {
      flight.shift(
        -Math.cos(flight.heading) * slip,
        -Math.sin(flight.heading) * slip
      )
    }
  }

  /** The page stops: one easy curve, out of the dive and into its usual way. */
  private brake() {
    const { dive, flight, moved } = this
    if (this.wasDiving && this.goalAge >= 0) {
      this.goal = this.nextGoal(0.7)
      this.goalAge = -1
    }
    this.follow(moved)
    const cruise = CRUISE * Math.max(0.7, this.fit)
    const { x, y } = this.goal ?? flight
    const left = dive.braking
    flight.plunge(TICK, {
      heading: Math.atan2(y - flight.y, x - flight.x),
      speed: cruise,
      nimble: mix(2.4, 5, rise(0, 0.3, left)),
      keen: 9,
      eager: 9,
      stretch: 0,
      side: Math.sign(flight.spin) || 1,
      jaw: 0.4,
    })
    this.glide += (cruise - this.glide) * 0.2
    const slip = Math.max(0, flight.speed - this.glide) * TICK
    flight.shift(
      -Math.cos(flight.heading) * slip,
      -Math.sin(flight.heading) * slip
    )
  }

  /** The last word: the head is inside the window, with a margin. */
  private keepIn() {
    const { flight, view, leader } = this
    const isResting = this.still > RESTS
    const margin = isResting ? LOOSE : MARGIN
    /** Turning round in a dive, it would slip under the bar of the page. */
    const roof = this.dive.isBusy ? HEADER + MARGIN / 2 : margin
    const face = isResting ? 0 : leader.figure.unit * 1.5
    const fx = flight.x + Math.cos(flight.heading) * face
    const fy = flight.y + Math.sin(flight.heading) * face
    const back = (a: number, b: number, low: number, high: number) =>
      Math.max(0, low - Math.min(a, b)) - Math.max(0, Math.max(a, b) - high)
    const dx = back(flight.x, fx, margin, view.width - margin)
    const low = view.top + view.height - margin
    const dy = back(flight.y, fy, view.top + roof, low)
    if (dx === 0 && dy === 0) {
      this.isEntering = false
      return
    }
    if (this.isEntering && !this.dive.isOn) return
    this.isEntering = false
    flight.shift(clamp(dx, -PUSH, PUSH), clamp(dy, -PUSH, PUSH))
  }

  private readonly brushwork = new Brushwork()
  private unseen = 0
  /** It comes in from the edge, and nothing holds it inside yet. */
  private isEntering = false
  isLate = false

  private isOutOfSight(): boolean {
    const { view, leader } = this
    const { line, unit } = leader.figure
    return !line.some(
      ({ x, y }) =>
        x > -unit &&
        x < view.width + unit &&
        y > view.top - unit &&
        y < view.top + view.height + unit
    )
  }

  /** Wind runs along its flanks when it is fast. */
  private wind(view: View) {
    const { flight, stage, dice } = this
    const fast = rise(560, 1300, flight.speed)
    if (dice() > TICK * 22 * fast) return
    const side = (dice() - 0.5) * 260 * this.fit
    const back = dice() * 420
    const { heading } = flight
    const x = flight.x - Math.cos(heading) * back - Math.sin(heading) * side
    const y = flight.y - Math.sin(heading) * back + Math.cos(heading) * side
    if (y < view.top - 100 || y > view.top + view.height + 100) return
    stage.streak(x, y, heading, mix(60, 190, dice()) * mix(0.6, 1, fast))
  }

  /** Over the page: food first, else long curves through the window. */
  private roam(): Course {
    const { flight, view, pace } = this
    const food = this.snap()
    if (food) return food
    const { gaze } = this
    const look = gaze ? { look: gaze } : {}
    this.goal = this.brushwork.ahead(flight, view, TICK, this)
    this.goalAge = 0
    const wish = Math.atan2(this.goal.y - flight.y, this.goal.x - flight.x)
    const vx = Math.cos(wish)
    const vy = Math.sin(wish) + clamp(pace / 2400, -0.35, 0.35)
    return {
      heading: this.room.steer(
        flight,
        Math.atan2(vy, vx),
        flight.speed / flight.radius
      ),
      steady: 0.6,
      speed:
        CRUISE * Math.max(0.7, this.fit) * this.brushwork.tempo +
        Math.min(90, Math.abs(pace) * 0.1),
      ...look,
    }
  }

  /** Of many places in the window, one over empty paper and well ahead. */
  private nextGoal(dear = 0.22): Point {
    const { view, flight, room, dice } = this
    const low =
      view.top +
      clamp(
        this.floor - view.top + view.height * 0.4,
        view.height * 0.55,
        view.height * 0.84
      )
    let best = { x: view.width / 2, y: view.top + view.height / 2 }
    let least = Number.POSITIVE_INFINITY
    for (let i = 0; i < GOALS; i++) {
      const spot = {
        x: view.width * mix(0.1, 0.9, dice()),
        y: mix(view.top + view.height * 0.27, low, dice()),
      }
      const far = Math.hypot(spot.x - flight.x, spot.y - flight.y)
      const way = Math.atan2(spot.y - flight.y, spot.x - flight.x)
      const turn = Math.abs(turnBetween(flight.heading, way))
      const cost =
        room.at(spot.x, spot.y) +
        room.along([flight, spot]) * 1.6 +
        turn * dear +
        rise(view.width * 0.45, view.width * 0.15, far) * 1.4
      if (cost < least) {
        least = cost
        best = spot
      }
    }
    return best
  }

  /** Food in the air: one plan, one approach, one bite. See `Feeding`. */
  private snap(): Course | null {
    const { crumbs, flight, view, leader, feeding, pace } = this
    const { mouth } = flight
    const { unit, line } = leader.figure
    const reach = unit * 1.3 + 14
    if (this.eatHere(flight.maw, unit * BITES + 6)) {
      this.goal = null
      feeding.bit()
      flight.eat()
    }
    this.drawIn(flight.maw, reach)
    return feeding.course(TICK, {
      motion: flight,
      crumbs,
      view,
      carried: pace * GRIP,
      neck: Math.hypot(mouth.x - flight.x, mouth.y - flight.y),
      reach,
      body: line,
      size: Math.min(1, unit / DESKTOP_UNIT),
    })
  }

  /** Crumbs just before the open jaws are drawn in with the air. */
  private drawIn(mouth: Point, reach: number) {
    const { flight } = this
    for (const crumb of this.crumbs) {
      const dx = mouth.x - crumb.x
      const dy = mouth.y - crumb.y
      const far = Math.hypot(dx, dy) || 1
      const ahead = Math.cos(turnBetween(flight.heading, Math.atan2(-dy, -dx)))
      const pull = rise(reach * 2.1, reach, far) * clamp(ahead * 2)
      const close = rise(reach, reach * 0.5, far)
      const step = Math.min(far, (240 * pull + 520 * close) * TICK)
      crumb.x += (dx / far) * step
      crumb.y += (dy / far) * step
    }
  }

  // --------------------------------------------------- the last words, and home

  /** The reader goes back up: it flies onto its track, and along it. */
  private goHome() {
    const { flight, scene, view } = this
    const way = scene.wayHome(view.top)
    this.homeNear = way.map(({ near }) => near)
    const track = way.map(({ x, y, z }): Vec => [x, y, z])
    const [first, second] = track
    if (!(first && second)) return
    const [x, y] = first
    const heading = Math.atan2(second[1] - y, second[0] - x)
    const wide = flight.tightest * HOMEWARD
    const there = roundWay(flight, { x, y, heading }, wide)
    const flat = new Ride([flight.spot, ...there, ...track.map(level)])
    this.homeFrom = 1 - new Ride(track.map(level)).length / flat.length
    this.ride = new Ride(this.sinking([flight.spot, ...there, ...track]))
    /** Out of a dive it may come far faster than it can follow its track. */
    flight.speed = Math.min(flight.speed, FASTEST_HOME)
    flight.mount(scene.lastScale)
    this.nearAtStart = flight.nearHere
    this.go('home')
  }

  /** From the height it flies at into the depth of the rail, little by little. */
  private sinking(way: readonly Vec[]): Vec[] {
    const from = this.flight.z
    let far = 0
    const passed = way.map(([x, y], i) => {
      const [lastX, lastY] = way[i - 1] ?? [x, y]
      far += Math.hypot(x - lastX, y - lastY)
      return far
    })
    return way.map(([x, y, z], i): Vec => {
      const share = rise(0, SINKS, (passed[i] ?? 0) / far)
      return [x, y, mix(from, z, share)]
    })
  }

  /** True once it is on the rail again and the scene goes on, backwards. */
  private flyHome(at: number): boolean {
    const { flight, ride, homeNear, homeFrom } = this
    if (!ride) return false
    /** The farther the reader is ahead, the more it hurries. */
    const hurry = rise(0.95, 0.5, at)
    const share = flight.follow(TICK, ride, {
      speed: mix(3400, FASTEST_HOME, hurry),
      eager: mix(3, 16, hurry),
      jaw: 0.3,
      nimble: mix(3.2, 11, hurry),
    })
    const near =
      clamp((share - homeFrom) / (1 - homeFrom)) * (homeNear.length - 1)
    /** The far loops are small, so it flies away and is as small as they are. */
    const away = rise(0, homeFrom, share)
    flight.airy = Math.min(flight.airy, 1 - away)
    const there = homeNear[Math.round(near)] ?? 1
    flight.nearNow = mix(this.nearAtStart, there, away)
    flight.isOnRail = share > homeFrom && share < 1
    if (share < 1) return false
    this.enterScene(1)
    return true
  }

  private takeOffAgain() {
    this.flight.dismount()
    this.goal = null
    this.go('fly')
  }

  /** Far above the fall, with the dragon out of sight: it is a koi there. */
  private backToKoi() {
    const { leader } = this
    leader.figure.growth = KOI
    leader.figure.scale = this.koiScale()
    this.go('swim')
    this.catchUp(leader)
  }

  // --------------------------------------------------------------- the others

  /** One at the quiet top, more in the river, none near the fall or after. */
  private wanted(): number {
    const { view, most } = this
    if (this.beat !== 'swim' || this.nearness > 0) return 0
    const gone = this.climbs
      ? this.river.bed.height - view.height - view.top
      : view.top
    if (gone < view.height * 0.7) return Math.min(1, most)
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
      fish.figure.scale = this.fit
      others.push(fish)
      if (isStart) {
        const flow = { x: 0, y: 0 }
        const x = view.width * 0.16
        const y = view.top + view.height * 0.7
        river.flowAt(x, y, flow)
        fish.place(x, y, UP + 0.6, fish.length * 0.5, flow)
        this.jumped = true
      } else this.catchUp(fish)
    }
    const pool = this.pool()
    for (const [i, fish] of others.entries()) {
      fish.isTired = i >= wanted
      if (fish.outOfView(TICK, pool) < 0.3) continue
      if (i >= wanted) {
        others.splice(i, 1)
        this.jumped = true
        break
      }
      this.catchUp(fish)
    }
  }

  /** For the bench and the logs. */
  get facts() {
    const { beat, isAir, flight, leader, bites, at } = this
    if (beat === 'scene') {
      const [x, y] = leader.figure.head.frame.at
      return { beat, bites, at, x, y, heading: 0, vx: 0, vy: 0 }
    }
    if (isAir) {
      return {
        beat,
        bites,
        at,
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
      at,
      ...leader.nose,
      heading: leader.heading,
      vx: through.x,
      vy: through.y,
    }
  }
}

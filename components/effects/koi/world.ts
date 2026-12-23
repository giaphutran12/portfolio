import { DRAGON, KOI } from './beast/growth'
import { type Beast, fitOf, makeBeast, Scene } from './beast/scene'
import { Feeding } from './feeding'
import { type Course, Flight } from './flight'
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

const PART = 1 / 120
export const TICK = 1 / 60
const MOST_CRUMBS = 9
/** Its size over the page, against its size in the finished pose. */
const AFTERWARDS = 0.31
const CRUISE = 330
/** How quickly the picture follows the scroll, a second. */
const FOLLOWING = 9
/** And how much of the story may pass in a second, however fast one scrolls. */
const FASTEST_STORY = 0.85
/** So many windows before the fall the koi gets ready for it. */
const APPROACH = 1.3
/** The dragon moves along with the window by this share. */
const GRIP = 0.985
/** Seconds out of the window, after which it comes in from the edge again. */
const MOST_UNSEEN = 0.1
const LOOPS = 1.96
const LOOP_START = Math.PI * 1.58
const GOALS = 36
const UP = -Math.PI / 2
const DOWN = Math.PI / 2

/** What the one animal is doing. In `scene` the scroll moves it. */
export type Beat = 'swim' | 'scene' | 'fly' | 'rush' | 'home'

/** Where the page holds still for the scene, in page pixels. */
export interface Span {
  start: number
  /** How far the reader scrolls while it holds still. */
  travel: number
}

/** What the world asks of the painter: thrown water, ink, rings. */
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
  /** The words the last loops go round. */
  ending: Words | null = null
  /** The picture at the end of the page. It keeps above that. */
  floor = Number.POSITIVE_INFINITY
  most: number
  clock = 0
  /** How far the water moved with the reader in this tick. */
  carried = 0
  private stage: Stage
  private dice: Dice
  private spawned = 0
  private jumped = false
  private still = 0
  private goal: Point | null = null
  private goalAge = 0
  private hasCircled = false
  /** The designed way of the last loops, or of the flight home. */
  ride: Ride | null = null
  homeNear: readonly number[] = []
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
    return this.beat === 'fly' || this.beat === 'rush' || this.beat === 'home'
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
    const isJump = Math.abs(scrolled) > view.height * 0.9
    const pace = isJump ? 0 : scrolled / TICK
    this.pace += (pace - this.pace) * 0.13
    if (Math.abs(this.pace) < 1) this.pace = 0
    this.still = Math.abs(this.pace) > 40 ? 0 : this.still + TICK
    this.clock += TICK
    this.age += TICK
    if (this.rush) this.rush.speed *= 0.82
    /** Scrolling down is the river running faster. Everything in it goes along. */
    this.carried = this.beat === 'swim' ? Math.max(0, this.pace) * TICK : 0

    this.moveCrumbs()
    this.stock(false)
    this.lead(scroll)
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
      pace,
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
    const left = (span.start - view.top) / view.height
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
    leader.figure.growth = KOI
    leader.figure.scale = this.koiScale()
    const { nearness } = this
    const { x, y } = this.scene.start
    leader.station.x = mix(AT_REST.x, x / view.width, nearness)
    leader.station.y = mix(AT_REST.y, y / view.height, nearness)
    leader.carry(this.carried)
    const pool = this.pool()
    if (leader.outOfView(TICK, pool) > 0.2) this.catchUp(leader)
    for (let i = 0; i < 2; i++) leader.step(PART, pool)
    leader.pose(TICK)
    if (leader.ate) this.bite(leader, leader.ate)
    if (at >= 0) this.enterScene(this.isOutOfSight() ? clamp(at) : 0)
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
    this.isLate = at > 1.02
    const most = FASTEST_STORY * TICK * (this.isLate ? 2.6 : 1)
    this.at += clamp(step, -most, most)
    if (Math.abs(goal - this.at) < 1e-5) this.at = goal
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
    this.eatHere({ x, y }, leader.figure.unit * 1.4)
  }

  private eatHere({ x, y }: Point, reach: number): boolean {
    let hasEaten = false
    for (const crumb of this.crumbs) {
      if (crumb.isEaten || Math.hypot(crumb.x - x, crumb.y - y) > reach)
        continue
      crumb.isEaten = true
      hasEaten = true
      this.bites += 1
      this.stage.splash(crumb.x, crumb.y, { count: 12, force: 260, wide: 6 })
      this.stage.ring(crumb.x, crumb.y, 1.6)
    }
    return hasEaten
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
    const isUp = pace < -60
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
    flight.nearNow = 1
    this.goal = null
    this.jumped = true
    /** It needs a moment to come in from the edge. */
    this.unseen = -1
    this.go('fly')
  }

  private fly(scroll: number) {
    const { flight, leader, view } = this
    const { figure } = leader
    const at = this.sceneAt(scroll)
    if (at < 1 && this.beat !== 'home') this.goHome()
    if (at >= 1 && this.beat === 'home') this.takeOffAgain()
    figure.growth = { ...DRAGON, length: this.fullLength }
    const size = this.beat === 'home' ? this.scene.lastScale : this.airScale
    figure.scale +=
      (size - figure.scale) * (this.beat === 'home' ? 0.05 : 0.009)

    if (this.beat === 'home') {
      if (at < 0 && this.isOutOfSight()) {
        this.backToKoi()
        return
      }
      if (this.flyHome()) return
    } else if (this.beat === 'rush') this.circle()
    else {
      if (this.pace !== 0) flight.shift(0, this.pace * TICK * GRIP)
      this.unseen = this.isOutOfSight() ? this.unseen + TICK : 0
      if (this.unseen > MOST_UNSEEN) {
        this.flyIn()
        flight.pose(TICK)
        return
      }
      flight.step(TICK, this.roam())
    }
    flight.pose(TICK)
    this.wind(view)
  }

  private unseen = 0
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
    const { flight, view, pace, ending, goal } = this
    const food = this.snap()
    if (food) return food
    const { gaze } = this
    const look = gaze ? { look: gaze } : {}
    if (ending) {
      const share = (ending.y - view.top) / view.height
      const isHere = share > 0.24 && share < 0.74
      if (!isHere && (share < 0 || share > 1)) this.hasCircled = false
      if (isHere && !this.hasCircled && this.still > 0.15 && this.age > 1) {
        this.beginCircle(ending)
      }
    }
    this.goalAge += TICK
    const near = goal ? Math.hypot(goal.x - flight.x, goal.y - flight.y) : 0
    if (!goal || near < flight.radius * 1.5 || this.goalAge > 7) {
      this.goal = this.nextGoal()
      this.goalAge = 0
    } else if (pace !== 0) goal.y += pace * TICK
    const { x, y } = this.goal ?? flight
    const wish = flight.toward(x, y)
    const vx = Math.cos(wish)
    const vy = Math.sin(wish) + clamp(pace / 2400, -0.35, 0.35)
    return {
      heading: this.room.steer(
        flight,
        Math.atan2(vy, vx),
        flight.speed / flight.radius,
        view
      ),
      speed:
        CRUISE * Math.max(0.7, this.fit) + Math.min(90, Math.abs(pace) * 0.1),
      ...look,
    }
  }

  /** Of many places in the window, one over empty paper and well ahead. */
  private nextGoal(): Point {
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
        turn * 0.22 +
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
    if (this.eatHere(mouth, reach)) {
      this.goal = null
      feeding.bit()
    }
    this.drawIn(mouth, reach)
    return feeding.course(TICK, {
      motion: flight,
      crumbs,
      view,
      carried: pace * GRIP,
      neck: Math.hypot(mouth.x - flight.x, mouth.y - flight.y),
      reach,
      body: line,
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
      crumb.x += (dx / far) * pull * 240 * TICK
      crumb.y += (dy / far) * pull * 240 * TICK
    }
  }

  // --------------------------------------------------- the last words, and home

  /** Two rounds about the last words, in front of the letters and behind. */
  private beginCircle(words: Words) {
    const { flight, view, leader } = this
    const side = flight.x < view.width / 2 ? 1 : -1
    const wide = Math.min(view.width * 0.44, words.width / 2 + 90)
    const tall = Math.max(leader.figure.unit * 4, words.height / 2 + 84)
    const spots: Vec[] = [
      flight.spot,
      [
        flight.x + Math.cos(flight.heading) * 160,
        flight.y + Math.sin(flight.heading) * 160,
        0,
      ],
    ]
    const steps = 24
    for (let i = 0; i <= steps; i++) {
      const turn = LOOP_START + (i / steps) * LOOPS * 2 * Math.PI
      spots.push([
        words.x + side * Math.cos(turn) * wide,
        words.y + Math.sin(turn) * tall,
        Math.sin(turn) * 60,
      ])
    }
    this.ride = new Ride(spots, flight.radius * 1.1)
    flight.mount()
    this.hasCircled = true
    this.go('rush')
  }

  private circle() {
    const { flight, ride, pace, crumbs } = this
    const share = ride ? flight.follow(TICK, ride, { speed: 900, jaw: 0.4 }) : 1
    if (share < 1 && Math.abs(pace) < 60 && crumbs.length === 0) return
    this.goal = null
    this.go('fly')
  }

  /** The reader goes back up: it flies onto its track, and along it. */
  private goHome() {
    const { flight, scene, view } = this
    const way = scene.wayHome(view.top)
    this.homeNear = way.map(({ near }) => near)
    this.ride = new Ride([
      flight.spot,
      [
        flight.x + Math.cos(flight.heading) * 140,
        flight.y + Math.sin(flight.heading) * 140,
        0,
      ],
      ...way.map(({ x, y }): Vec => [x, y, 0]),
    ])
    flight.mount()
    flight.isHoming = true
    this.go('home')
  }

  /** True once it is on the rail again and the scene goes on, backwards. */
  private flyHome(): boolean {
    const { flight, ride, homeNear } = this
    if (!ride) return false
    const share = flight.follow(TICK, ride, {
      speed: 3400,
      jaw: 0.3,
      nimble: 3.2,
    })
    const at = clamp((share - 0.12) / 0.88) * (homeNear.length - 1)
    flight.nearNow = homeNear[Math.round(at)] ?? 1
    if (share < 1) return false
    this.enterScene(1)
    return true
  }

  private takeOffAgain() {
    this.flight.isHoming = false
    this.flight.nearNow = 1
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
    if (view.top < view.height * 0.7) return Math.min(1, most)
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

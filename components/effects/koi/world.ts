import { type Course, Flight } from './flight'
import { clamp, mix, type Point, rise, turnBetween } from './numbers'
import { type Dice, makeDice } from './random'
import { Ride } from './ride'
import { type Fall, River } from './river'
import { Room } from './room'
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
const BITES_TO_CHANGE = 12
const MOST_CRUMBS = 9
const KOI_GROWTH = 0.13
/** How small a koi looks against the fall. */
const FAR_AWAY = 0.4
/** Distance of the eye above the page, as in the shaders. */
const EYE = 1500
const BECOME_SECONDS = 1.9
const LOOPS = 1.75
/** Fish keep at least this much water above the footer. */
const LEAST_WATER = 420
const CLOUD_SECONDS = 4.5
/** How long it stays away when the reader rests. */
const REST_SECONDS = 6.5
const CRUISE = 370
/** Its size once the change is over, against its size in the lunge. */
const AFTERWARDS = 0.5
/** A smaller body turns in smaller circles. */
const TIGHT = 0.62
const CROSSINGS = 60
const ENTRANCE_SECONDS = 2.4
const UP = -Math.PI / 2
const DOWN = Math.PI / 2

/** What the leader is doing. Everything from `gather` to `soar` is one shot. */
export type Beat =
  | 'swim'
  | 'plunge'
  | 'climb'
  | 'thrown'
  | 'gather'
  | 'drive'
  | 'become'
  | 'soar'
  | 'fly'
  | 'away'
  | 'rush'
  | 'circle'
  | 'dive'
  | 'gone'
  | 'return'

const CLIMBING: ReadonlySet<Beat> = new Set([
  'climb',
  'thrown',
  'gather',
  'drive',
])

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
  readonly flight: Flight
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
  /** How much the air above moves with the reader: the camera's grip. */
  grip = 0
  fire = 0
  /** Where a wave of light runs down the scales, below 0 for none. */
  glint = -1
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
  breach: Point = { x: 0, y: 0 }
  side = 1
  /** How much of the designed path is flown, 0 to 1. */
  private way = 0
  private spawned = 0
  private jumped = false
  private awayFor = 0
  private cloudIn = 1.5
  private isHurried = false
  private isWaiting = false
  private lanes: readonly Point[] = []
  private poured = 0
  private wasScale = 1
  private wasDragon = 0
  /** What is left to pull out of the water of the koi it was. */
  private koiLength = 0
  /** Broken water where the body comes out. */
  crown: (Point & { size: number; age: number }) | null = null
  shot: Ride | null = null

  constructor(view: View, stage: Stage, { seed = 1, most = 3 } = {}) {
    this.view = view
    this.stage = stage
    this.most = most
    this.dice = makeDice(seed)
    this.leader = new Swimmer(LEADER, { x: 0.62, y: 0.6 })
    this.flight = new Flight(this.leader.figure)
  }

  /** Called once the river is laid and the screen is known. */
  start() {
    const { view, leader, river } = this
    const { fall } = river.bed
    if (fall && view.top > fall.bottom - view.height * 0.2) {
      this.becomeUnseen()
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

  /** One sixtieth of a second. `top` is where the reader is now. */
  tick(top: number) {
    const scrolled = top - this.view.top
    this.view.top = top
    const quick = Math.abs(scrolled) > this.view.height * 1.5
    const pace = quick ? 0 : scrolled / TICK
    this.pace += (pace - this.pace) * 0.13
    if (Math.abs(this.pace) < 1) this.pace = 0
    this.still = Math.abs(this.pace) > 40 ? 0 : this.still + TICK

    this.tempo += (this.wantedTempo() - this.tempo) * 0.09
    const seconds = TICK * this.tempo
    this.poured += ((this.crown ? 1 : 0) - this.poured) * 0.12
    this.shy += ((this.isAir ? 1 : 0) - this.shy) * 0.2
    this.clock += seconds
    this.age += seconds
    if (this.rush) this.rush.speed *= 0.82

    this.moveCrumbs(seconds)
    this.stock(false)
    const pool = this.pool()
    this.lead(seconds, scrolled, pool)
    const scale = this.distance()
    for (const fish of this.others) {
      fish.figure.scale = scale
      for (let i = 0; i < 2; i++) fish.step(PART * this.tempo, pool)
      fish.pose(seconds)
      if (fish.ate) this.bite(fish, fish.ate)
    }
  }

  private wantedTempo(): number {
    if (this.beat !== 'become') return 1
    return this.age > 0.16 && this.age < 0.62 ? 0.3 : 1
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
    const isShot = beat === 'gather' || beat === 'drive'
    const { x, y } = leader.nose
    return {
      river,
      view,
      pace,
      crumbs,
      rush,
      fish:
        this.isAir || beat === 'gone' ? this.others : [leader, ...this.others],
      shadow:
        this.isAir && flight.z > -100
          ? { x: flight.x + 30, y: flight.y + 60 }
          : null,
      clearing: isShot ? { x, y, size: 380 } : null,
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

  /** How ready the leader is, from the way it came and what was eaten. */
  get ready(): number {
    const { fall } = this.river.bed
    const way = fall
      ? clamp((this.view.top + this.view.height * 0.5) / fall.top)
      : 0
    return clamp(way * 0.7 + this.bites / BITES_TO_CHANGE)
  }

  private lead(seconds: number, scrolled: number, pool: Pool) {
    if (this.isAir) {
      this.grip += (this.wantedGrip() - this.grip) * 0.03
      if (this.grip > 0.002) {
        const carried = scrolled * this.grip
        this.flight.shift(0, carried)
        this.breach.y += carried
      }
      this.fly(seconds)
      return
    }
    if (this.beat === 'gone') {
      this.watchForReturn()
      return
    }
    this.inWater(seconds, pool)
  }

  // ------------------------------------------------------------- in the water

  private inWater(seconds: number, pool: Pool) {
    const { leader, view, river, beat } = this
    const { fall } = river.bed
    leader.figure.scale = this.distance()
    if (beat === 'swim') {
      const grown = this.ready * KOI_GROWTH
      if (Math.abs(leader.dragon - grown) > 0.0015) {
        leader.grow(leader.dragon + (grown - leader.dragon) * 0.03)
      }
    }
    if (beat === 'plunge' && fall && this.meetFall(fall, pool)) {
      if (view.top > fall.bottom + 40) this.becomeUnseen()
      return
    }
    if (this.mustLeap) {
      this.leap(leader.nose.y)
      this.fly(seconds)
      return
    }
    leader.order = this.orderFor(seconds)
    if (this.isAir) {
      this.fly(seconds)
      return
    }
    for (let i = 0; i < 2; i++) leader.step(PART * this.tempo, pool)
    leader.pose(seconds)
    if (leader.ate) this.bite(leader, leader.ate)

    if (fall && view.top > fall.bottom + 40) {
      if (leader.outOfView(seconds, pool) > 0.25) this.becomeUnseen()
      else if (beat === 'swim' && this.still > 0.5) this.go('gather')
      return
    }
    if (beat !== 'swim') return
    if (this.bites >= BITES_TO_CHANGE) {
      this.go('gather')
      return
    }
    if (fall && this.nearsFall()) {
      this.go('plunge')
      return
    }
    if (leader.outOfView(seconds, pool) > 0.3) this.catchUp(leader, true)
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
   * It lets the water take it over the lip, out of sight, and starts up again
   * from the pool as soon as the reader can see the foot of the fall.
   */
  private meetFall(fall: Fall, pool: Pool): boolean {
    const { leader, view, river } = this
    const low = view.top + view.height
    const start = Math.min(fall.bottom + 50, low + 70)
    const canSee = low > mix(fall.top, fall.bottom, 0.62)
    if (!this.isWaiting) {
      const { y } = leader.middle
      const isInView = y > view.top - 90 && y < low + 90
      if (isInView) return false
      this.isWaiting = true
    }
    if (!canSee) return true
    const flow = { x: 0, y: 0 }
    const x = river.climbX(start)
    river.flowAt(x, start, flow)
    leader.figure.scale = this.distance()
    leader.place(x, start, UP, 560, flow)
    for (let i = 0; i < 6; i++) leader.step(PART, pool)
    this.isWaiting = false
    this.jumped = true
    this.go('climb')
    return true
  }

  /** The reader moves on and the lip leaves the screen: now or never. */
  private get mustLeap(): boolean {
    const { river, view, pace, beat, leader } = this
    const { fall } = river.bed
    if (!(fall && CLIMBING.has(beat)) || pace < 40) return false
    const { y } = leader.nose
    const isSeen = y > view.top + 90 && y < view.top + view.height - 40
    return isSeen && fall.top - view.top < view.height * 0.1
  }

  private orderFor(seconds: number) {
    const { leader, river, age, beat, stage } = this
    const { fall } = river.bed
    const { x, y } = leader.nose
    const middle = fall ? river.climbX(y - 90) : this.view.width / 2
    const toMiddle = clamp((middle - x) / 60, -0.6, 0.6)
    const isUp = Math.sin(leader.heading) < -0.35
    const fast = 330
    if (beat === 'plunge' && fall) {
      const isAtFoot = y > fall.bottom - 330
      if (isAtFoot || age > 5) this.go('climb')
      return {
        heading: DOWN - clamp((middle - x) / 260, -0.5, 0.5),
        speed: fast * 1.7 + Math.max(0, this.pace) * 0.5,
        power: 1.2,
        might: 1.6,
      }
    }
    if (beat === 'climb' && fall) {
      const share = (fall.bottom - y) / (fall.bottom - fall.top)
      if (share > 0.42 || age > 3) {
        this.go('thrown')
        stage.splash(x, y, { count: 46, force: 520, wide: 3 })
        stage.ring(x, y, 2.4)
      }
      return {
        heading: UP + toMiddle,
        speed: isUp ? fast * mix(1.5, 1.8, rise(0, 1.4, age)) : fast * 0.6,
        power: 1.4,
        might: 2.6,
      }
    }
    if (beat === 'thrown') {
      if (age > 0.5) this.go('gather')
      this.throwBack(seconds)
      return { heading: UP + 1.5 * Math.sin(age * 4.2), speed: 40, power: 0.2 }
    }
    if (beat === 'gather') {
      if (age > 0.4) this.go('drive')
      if (age > 0.2 && age < 0.2 + seconds * 1.5) stage.ring(x, y, -1.4)
      return { heading: UP + toMiddle * 0.3, speed: fast * 0.5, power: 0.3 }
    }
    if (beat === 'drive') {
      const lip = this.lipFor()
      if (y < lip || age > 4.2) this.leap(lip)
      if (this.dice() < seconds * 26) {
        stage.splash(x, y + 20, { count: 2.4, force: 330, wide: 2.4 })
      }
      return {
        heading: UP + toMiddle,
        speed: fast * mix(1.9, 3.3, rise(0, 0.8, age)),
        power: 1.6,
        might: 3.4,
      }
    }
    return null
  }

  /** The surface it breaks: the lip of the fall, or right here. */
  private lipFor(): number {
    const { view, river, leader } = this
    const { fall } = river.bed
    const here = view.top + view.height * 0.42
    if (!fall || leader.nose.y > fall.bottom + 200) return here
    if (view.top + view.height < fall.top || view.top > fall.bottom) return here
    return Math.max(fall.top + 6, view.top + view.height * 0.12)
  }

  /** The weight of the fall wins once. */
  private throwBack(seconds: number) {
    const push = 1150 * rise(0.62, 0.05, this.age) * seconds
    for (const link of this.leader.body.links) link.vy += push
  }

  // --------------------------------------------------------------- the change

  private leap(lip: number) {
    const { leader, flight, stage, view } = this
    const { x } = leader.nose
    const { velocity } = leader.body
    this.breach = { x, y: lip }
    this.wasScale = leader.figure.scale
    this.wasDragon = leader.dragon
    this.side = x < view.width / 2 ? 1 : -1
    const speed = Math.max(200, Math.hypot(velocity.x, velocity.y))
    flight.figure.canFly = true
    const steps = Math.ceil(leader.length / 6)
    const line = Array.from({ length: steps }, (_, i) => {
      const far = leader.skull * leader.length + i * 6
      const spot = leader.body.at(Math.min(far, leader.length - 1))
      const { roll, depth } = leader.body.trail.read(far)
      return { ...spot, z: depth, roll }
    })
    flight.begin(line, leader.bearing, speed)
    flight.shown = leader.length * (1 - leader.skull)
    this.koiLength = flight.shown
    flight.mount()
    this.way = 0
    this.shot = this.shotPath()
    this.grip = 1
    this.go('become')
    stage.splash(x, lip, { count: 130, force: 900, wide: 1.9, size: 1.25 })
    stage.splash(x, lip, { count: 26, force: 640, wide: 1.4, size: 3.2 })
    stage.ring(x, lip, 4)
    for (let i = 0; i < 9; i++) {
      stage.puff(x + (i - 4) * 46, lip + 20, {
        vx: (i - 4) * 62,
        vy: -150 + Math.abs(i - 4) * 24,
        life: 2.6,
        size: 100 + 20 * (4 - Math.abs(i - 4)),
        thick: 0.2,
        bright: 0.95,
      })
    }
  }

  private wantedGrip(): number {
    return this.beat === 'become' || this.beat === 'soar' ? 1 : 0
  }

  private fly(seconds: number) {
    const { flight, leader } = this
    if (this.beat !== 'become' && this.beat !== 'soar') {
      const { figure } = leader
      figure.scale += (this.fit * AFTERWARDS - figure.scale) * 0.03
    }
    const isRiding = this.ride(seconds) || this.finish(seconds)
    const course = isRiding ? null : this.course(seconds)
    if (this.isAir) {
      if (course) flight.step(seconds, course)
      this.weather(seconds)
      flight.pose(seconds)
      leader.figure.eaten = this.eaten
      leader.figure.glint = this.glint
    }
  }

  /**
   * The body is lost in mist here and there and found again, and wind runs
   * along its flanks when it is fast.
   */
  private weather(seconds: number) {
    const { flight, stage, dice, beat, view } = this
    for (const cloud of flight.clouds) cloud.age += seconds / CLOUD_SECONDS
    flight.clouds = flight.clouds.filter(({ age }) => age < 1)
    if (beat === 'fly' && flight.clouds.length < 2) {
      this.cloudIn -= seconds
      if (this.cloudIn < 0) {
        this.cloudIn = mix(2.2, 5, dice())
        const ahead = mix(-0.2, 0.7, dice()) * flight.speed
        const size = mix(150, 260, dice()) * this.fit
        const x = flight.x + Math.cos(flight.heading) * ahead
        const y = flight.y + Math.sin(flight.heading) * ahead
        flight.clouds.push({ x, y, size, age: 0 })
      }
    }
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
    const { beat } = this
    if (beat === 'return') return this.returning()
    return this.roaming(seconds)
  }

  /**
   * The way of the shot, drawn for the screen: over the lip, a hang at the
   * top, down across the fall, close past the eye and away.
   */
  private shotPath(): Ride {
    const { view, breach, side, flight } = this
    const { width, height, top } = view
    const wide = Math.min(1, width / 1250)
    const spot = (x: number, y: number, z: number): Vec => {
      const near = 1 / (1 - z / EYE)
      const reach = side * mix(0.62, 1, wide)
      return [
        width / 2 + (x * reach * width) / near,
        height / 2 + ((y - 0.5) * height) / near,
        z,
      ]
    }
    const lip = breach.y - top
    const { x, z, heading } = flight
    const y = flight.y - top
    const start = 64
    /** The top of the leap stays below the menu bar. */
    const peak = Math.max(lip - 96, Math.min(lip - 24, height * 0.155))
    return new Ride([
      [x, y, z],
      [x + Math.cos(heading) * start, y + Math.sin(heading) * start, z],
      [x + side * 26, peak + 26, 34],
      [x + side * 128, peak, 56],
      spot(0.23, 0.235, 130),
      spot(0.34, 0.4, 210),
      spot(0.23, 0.63, 330),
      spot(-0.02, 0.66, 480),
      spot(-0.27, 0.5, 700),
      spot(-0.36, 0.26, 760),
      spot(-0.2, 0.15, 560),
      spot(0.06, 0.24, 260),
      spot(0.3, 0.42, 90),
      spot(0.42, 0.62, 40),
    ])
  }

  /** Beats four and five. True while the ride lasts. */
  private ride(seconds: number): boolean {
    const { beat, age, leader, flight, view, stage, breach, shot } = this
    if (!shot || (beat !== 'become' && beat !== 'soar')) return false
    const share = beat === 'become' ? clamp(age / BECOME_SECONDS) : 1
    if (beat === 'become') {
      leader.figure.scale = mix(this.wasScale, this.fit, rise(0, 0.8, share))
      leader.figure.grow(mix(this.wasDragon, 1, share ** 0.85))
      this.fire = rise(0.55, 0.85, share)
      this.glint = rise(0.2, 1, share) * 1.35 - 0.12
      if (share >= 1) {
        leader.figure.grow(1)
        this.go('soar')
      }
    } else {
      this.fire = 1
      this.glint = 1.25 + age
      leader.figure.scale =
        this.fit * mix(1, AFTERWARDS, rise(0.6, 1, this.way))
    }
    const way = flight.follow(seconds, shot, {
      top: view.top,
      speed:
        beat === 'become' ? mix(620, 860, share) : mix(860, 1060, clamp(age)),
      jaw:
        beat === 'become'
          ? mix(0.1, 0.75, rise(0.45, 0.85, share))
          : 0.75 * rise(1.3, 0.4, age),
      agile: 4.4,
    })
    this.way = way
    if (beat === 'become') flight.drawUp(seconds * 170, this.koiLength * 0.6)
    this.crown = Number.isFinite(flight.shown)
      ? { ...breach, size: mix(34, 66, share), age: this.crown?.age ?? 0 }
      : null
    if (this.crown) this.crown.age += seconds
    if (this.crown && this.dice() < seconds * 70) {
      stage.splash(breach.x, breach.y, { count: 3, force: 460, wide: 2.4 })
    }
    if (way >= 0.99) {
      this.crown = null
      this.way = 0
      this.lanes = this.wayOut()
      this.go('fly')
    }
    return true
  }

  /** Where the body comes out of the water, for the painter to cover. */
  get pouring(): readonly [number, number, number] {
    const { breach, poured } = this
    return [breach.x, breach.y, poured < 0.01 ? 0 : poured]
  }

  /** For the bench: straight to the dragon. */
  showDragon() {
    this.becomeUnseen()
  }

  /** It changed while nobody saw. It comes in as a dragon. */
  private becomeUnseen() {
    const { leader } = this
    leader.figure.canFly = true
    leader.figure.scale = this.fit * AFTERWARDS
    leader.figure.grow(1)
    this.fire = 1
    this.glint = -1
    this.comeIn()
  }

  // ------------------------------------------------------------------- flight

  private comeIn() {
    const { flight, view, pace, dice, room } = this
    if (this.isPast) {
      this.fire = 0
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
    flight.clouds = []
    this.eaten = 0
    this.grip = 0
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
      tight: TIGHT * 0.7,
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
    const high = Math.max(view.top + 90, words.y - view.height * 0.62)
    const low = words.y - words.height * 0.5 - 40
    for (const [i, reach] of [0.37, -0.36, 0.33, -0.27].entries()) {
      const y = mix(high, low, i / 3.4)
      const x = width * (0.5 + side * reach)
      spots.push([x, y, i % 2 === 0 ? 210 : -60])
      spots.push([x - side * Math.sign(reach) * width * 0.045, y + 46, 120])
    }
    const loops = LOOPS * 2 * Math.PI
    const steps = 17
    for (let i = 0; i <= steps; i++) {
      const share = i / steps
      const turn = Math.PI * 1.06 + share * loops
      const near = 1 - share ** 1.5
      const wide =
        Math.min(width * 0.46, words.width / 2 + 120) * mix(0.3, 1, near)
      const tall = (words.height / 2 + 100) * mix(0.42, 1, near)
      spots.push([
        words.x + side * Math.cos(turn) * wide,
        words.y + Math.sin(turn) * tall,
        Math.sin(turn) > 0 ? 185 : -150,
      ])
    }
    spots.push([words.x, words.y, 0])
    return new Ride(spots)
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
        this.fire = 0
        this.way = 0
        this.go('gone')
      }
    }
    return true
  }

  private watchForReturn() {
    const { ending, view, flight, leader, stage } = this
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
      roll: -1.17,
    }))
    flight.begin(line, UP + 0.3, 900)
    flight.shown = 12
    this.eaten = 0
    this.fire = 1
    leader.figure.settle()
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
    const { beat, isAir, flight, leader, bites } = this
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
  'become',
  'soar',
  'fly',
  'away',
  'rush',
  'circle',
  'dive',
  'return',
])

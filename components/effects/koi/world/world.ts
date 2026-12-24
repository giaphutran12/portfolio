import { DRAGON, KOI } from '@/components/effects/koi/body/growth'
import { Meal } from '@/components/effects/koi/eating/meal'
import { fitOf } from '@/components/effects/koi/falling/fall-camera'
import {
  type DragonRig,
  FallScene,
  makeDragonRig,
} from '@/components/effects/koi/falling/fall-scene'
import { limitStoryStep } from '@/components/effects/koi/falling/story-step'
import { WayHome } from '@/components/effects/koi/falling/way-home'
import { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import { Flight } from '@/components/effects/koi/flying/flight'
import { ScrollDive } from '@/components/effects/koi/flying/scroll-dive'
import { WindowLag } from '@/components/effects/koi/motion/window-lag'
import type { Box } from '@/components/effects/koi/shared/box'
import { SWIM_STEP, TICK } from '@/components/effects/koi/shared/clock'
import type { DrawnFood, FoodPiece } from '@/components/effects/koi/shared/food'
import {
  clamp,
  mix,
  type Point,
  rise,
  UP,
} from '@/components/effects/koi/shared/numbers'
import { type Dice, makeDice } from '@/components/effects/koi/shared/random'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import type { WindowView } from '@/components/effects/koi/shared/window-view'
import { Shoal } from '@/components/effects/koi/swimming/shoal'
import {
  type Character,
  type Pool,
  type Rush,
  Swimmer,
} from '@/components/effects/koi/swimming/swimmer'
import { River } from '@/components/effects/koi/water/river'
import { Arrival } from './arrival'
import { keepKoiIn, takenAlong } from './koi-in-window'
import { CRUISE, Pilot } from './pilot'
import { RESTS } from './staying-in-window'

const AFTERWARDS = 0.31
const FOLLOWING = 9
const FASTEST_STORY = 0.85
const LATE_STEP = 0.012
const APPROACH = 1.3
const SLACK = 0.15
const HEEDS = 1300
const JUMP = 3
const LEAST_JUMP = 2800
const GROWS = 0.04
const MOST_UNSEEN = 0.1
const DANCES_OUT = 0.9
const GROWN = 0.5

export type Activity = 'swim' | 'scene' | 'fly' | 'home'

export interface FallStretch {
  start: number
  travel: number
}

const MAIN_ANIMAL: Character = {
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

export class World {
  readonly river = new River()
  readonly emptySpace = new EmptySpace()
  readonly mainAnimal: Swimmer
  readonly fallScene: FallScene
  readonly flight: Flight
  readonly meal: Meal
  readonly arrival = new Arrival()
  private readonly shoal: Shoal
  private readonly pilot: Pilot
  private readonly wayHome: WayHome
  view: WindowView
  fallStretch: FallStretch | null = null
  storyProgress = 0
  scrollSpeed = 0
  rush: Rush | null = null
  activity: Activity = 'swim'
  gaze: Point | null = null
  lastWords: Point | null = null
  people: Box | null = null
  floor = Number.POSITIVE_INFINITY
  most: number
  clock = 0
  carried = 0
  readonly dive = new ScrollDive()
  scrolledPx = 0
  private readonly water = new WindowLag()
  private isCatchingUpJump = false
  readerJumped = false
  readonly waterEffects: WaterEffects
  readonly dice: Dice
  bodyWasMovedUnseen = false
  secondsSinceScroll = 0
  isLate = false
  private unseen = 0
  private readonly fullLength: number

  constructor(
    view: WindowView,
    stage: WaterEffects,
    {
      seed = 1,
      most = 3,
      beast = makeDragonRig(),
    }: { seed?: number; most?: number; beast?: DragonRig } = {}
  ) {
    this.view = view
    this.waterEffects = stage
    this.most = most
    this.dice = makeDice(seed)
    const { fallPath, seats, legs } = beast
    this.fullLength = fallPath.length
    this.mainAnimal = new Swimmer(MAIN_ANIMAL, { ...AT_REST }, { legs, seats })
    this.fallScene = new FallScene(fallPath, this.mainAnimal.animalBody)
    this.flight = new Flight(this.mainAnimal.animalBody)
    this.meal = new Meal(stage, this.dice)
    this.shoal = new Shoal(this)
    this.pilot = new Pilot(this, this.flight)
    this.wayHome = new WayHome(this.flight, this.fallScene)
  }

  waterHeightOf(y: number): number {
    const { fallStretch } = this
    return fallStretch
      ? y - clamp(y - fallStretch.start, 0, fallStretch.travel)
      : y
  }

  private storyProgressAt(scroll: number): number {
    const { fallStretch } = this
    return fallStretch
      ? (scroll - fallStretch.start) / fallStretch.travel
      : Number.NEGATIVE_INFINITY
  }

  get climbs(): boolean {
    return (this.fallStretch?.travel ?? 0) < 0
  }

  start(scroll = this.view.top) {
    const { view, mainAnimal, river } = this
    view.top = this.waterHeightOf(scroll)
    const at = this.storyProgressAt(scroll)
    if (at >= 1) {
      this.flyIn()
      return
    }
    const flow = { x: 0, y: 0 }
    mainAnimal.animalBody.scale = this.koiScale()
    const x = view.width * 0.74
    const y = view.top + view.height * 0.78
    river.flowAt(x, y, flow)
    mainAnimal.place(x, y, UP + 0.4, mainAnimal.length * 0.6, flow)
    for (let i = 0; i < 8; i++) mainAnimal.step(SWIM_STEP, this.pool())
    mainAnimal.pose(TICK)
    if (at >= 0) this.enterScene(clamp(at))
    this.shoal.stock(this.wanted(), true)
  }

  get isFlying() {
    return this.activity === 'fly' || this.activity === 'home'
  }

  takeJump() {
    const was = this.bodyWasMovedUnseen
    this.bodyWasMovedUnseen = false
    return was
  }

  private startActivity(beat: Activity) {
    if (beat !== 'fly') this.pilot.land()
    this.activity = beat
  }

  feed(x: number, y: number) {
    if (y > this.floor) return
    const isDragon =
      this.isFlying || (this.activity === 'scene' && this.storyProgress > GROWN)
    this.meal.drop({ x, y }, isDragon ? 'pearl' : 'grain')
  }

  tick(scroll: number) {
    this.clock += TICK
    this.moveWindow(scroll)
    this.noteScrollSpeed()
    if (this.rush) this.rush.speed *= 0.82
    this.carried = this.waterMoved()
    this.meal.drift(this.view, this)
    this.meal.appetite.digest(TICK)
    this.fallScene.size = this.meal.appetite.size
    this.shoal.stock(this.wanted(), false)
    this.moveMainAnimal(scroll)
    this.chew()
    this.moveShoal()
  }

  private moveWindow(scroll: number) {
    const { view } = this
    const top = this.waterHeightOf(scroll)
    this.scrolledPx = top - view.top
    view.top = top
    this.readerJumped =
      Math.abs(this.scrolledPx) > Math.max(LEAST_JUMP, view.height * JUMP)
    this.dive.sense(this.readerJumped ? 0 : this.scrolledPx, TICK)
    if (this.activity !== 'scene') this.isCatchingUpJump = false
    else if (this.readerJumped) this.isCatchingUpJump = true
  }

  private noteScrollSpeed() {
    const pace = this.readerJumped ? 0 : this.scrolledPx / TICK
    this.scrollSpeed += (pace - this.scrollSpeed) * 0.13
    if (Math.abs(this.scrollSpeed) < 1) this.scrollSpeed = 0
    this.secondsSinceScroll =
      Math.abs(this.scrollSpeed) > 40 ? 0 : this.secondsSinceScroll + TICK
  }

  private waterMoved(): number {
    const { water, scrolledPx, view } = this
    if (this.activity !== 'swim' || scrolledPx < 0) {
      water.settle(0)
      return 0
    }
    return water.follow(this.readerJumped ? 0 : scrolledPx, view.height * SLACK)
  }

  private chew() {
    if (this.isFlying) this.meal.chew(this.flight.held, this.flight.chewing)
    else this.meal.mouthfuls = []
  }

  private moveShoal() {
    this.shoal.step(this.carried, this.nearness > 0)
    for (const fish of this.others) {
      if (fish.ate) this.meal.taken(fish, fish.ate)
    }
  }

  pool(): Pool {
    const { mainAnimal, river, foodPieces, rush, view, scrollSpeed } = this
    const isSwimming = this.activity === 'swim'
    return {
      river,
      view,
      scrollSpeed: clamp(scrollSpeed, -HEEDS, HEEDS),
      foodPieces,
      rush,
      fish: isSwimming ? [mainAnimal, ...this.others] : this.others,
    }
  }

  private moveMainAnimal(scroll: number) {
    if (this.activity === 'swim') this.swim(scroll)
    else if (this.activity === 'scene') this.playScene(scroll)
    else this.fly(scroll)
  }

  get fit(): number {
    return clamp(this.view.width / 1150, 0.5, 1.15)
  }

  private get nearness(): number {
    const { fallStretch, view } = this
    if (!fallStretch) return 0
    const left = Math.abs(fallStretch.start - view.top) / view.height
    return rise(APPROACH, 0.12, left)
  }

  private koiScale(): number {
    const { scale } = this.fallScene.start
    const { size } = this.meal.appetite
    return size * this.fit * (scale / this.fit) ** this.nearness
  }

  private swim(scroll: number) {
    const { mainAnimal, view } = this
    const at = this.storyProgressAt(scroll)
    if (at > 1) {
      this.flyIn()
      return
    }
    const { animalBody } = mainAnimal
    animalBody.growth = KOI
    animalBody.scale = clamp(
      this.koiScale(),
      animalBody.scale * (1 - GROWS),
      animalBody.scale * (1 + GROWS)
    )
    if (this.arrival.leads(this)) return
    const { nearness } = this
    const { x, y } = this.fallScene.start
    mainAnimal.station.x = mix(AT_REST.x, x / view.width, nearness)
    mainAnimal.station.y = mix(AT_REST.y, y / view.height, nearness)
    mainAnimal.carry(this.carried + takenAlong(this))
    const pool = this.pool()
    if (mainAnimal.outOfView(TICK, pool) > 0.2) this.catchUp(mainAnimal)
    for (let i = 0; i < 2; i++) mainAnimal.step(SWIM_STEP, pool)
    keepKoiIn(this)
    mainAnimal.pose(TICK)
    if (mainAnimal.ate) this.meal.fed(mainAnimal, mainAnimal.ate)
    if (at >= 0) this.enterScene(this.isOutOfSight() ? clamp(at) : 0)
  }

  catchUp(fish: Swimmer) {
    const { river, dice, view } = this
    const flow = { x: 0, y: 0 }
    const isLeader = fish === this.mainAnimal
    const x = isLeader
      ? fish.station.x * view.width
      : view.width * mix(0.12, 0.88, dice())
    const y = view.top + view.height + (isLeader ? 30 : mix(40, 300, dice()))
    river.flowAt(x, y, flow)
    const lean = (dice() - 0.5) * 0.3
    fish.place(x, y, UP + lean, flow.y + fish.length * 1.3, flow)
    this.bodyWasMovedUnseen = true
  }

  private enterScene(at: number) {
    const isFar = this.isOutOfSight()
    this.storyProgress = at
    this.fallScene.take(at, this.view.top, isFar)
    if (isFar) this.bodyWasMovedUnseen = true
    this.startActivity('scene')
  }

  private playScene(scroll: number) {
    const at = this.storyProgressAt(scroll)
    this.advanceStory(at)
    this.fallScene.pose(this.storyProgress, TICK, {
      top: this.view.top,
      look: this.gazeInWindow(),
    })
    if (at < 0 && this.storyProgress < 0.004) this.swimAgain()
    else if (at >= 1 && this.storyProgress > 0.995) this.takeOff()
    else if (this.storyProgress <= 0.42) this.climbThroughWater()
  }

  private advanceStory(at: number) {
    const goal = clamp(at)
    const left = goal - this.storyProgress
    const step = left * (1 - Math.exp(-TICK * FOLLOWING))
    this.isLate = at > 1.02 || at < -0.02
    const most = FASTEST_STORY * TICK * (this.isLate ? 2.6 : 1)
    const least = this.isLate ? Math.min(Math.abs(left), LATE_STEP) : 0
    const wanted = Math.sign(left) * Math.max(Math.abs(step), least)
    this.storyProgress += limitStoryStep(this.fallScene, this.storyProgress, {
      step: clamp(wanted, -most, most),
      isLeaping: this.isCatchingUpJump,
    })
    const rest = Math.abs(goal - this.storyProgress)
    if (rest < 1e-5) this.storyProgress = goal
    if (rest < 0.01) this.isCatchingUpJump = false
  }

  private gazeInWindow(): Point {
    const { gaze, view } = this
    if (!gaze) return { x: 0, y: 0 }
    return {
      x: clamp((gaze.x / view.width) * 2 - 1, -1, 1),
      y: clamp(1 - ((gaze.y - view.top) / view.height) * 2, -1, 1),
    }
  }

  private swimAgain() {
    const { mainAnimal } = this
    mainAnimal.takeOver(mainAnimal.length * 1.1)
    mainAnimal.animalBody.growth = KOI
    this.startActivity('swim')
  }

  private climbThroughWater() {
    const { waterEffects, dice } = this
    const { head, unit } = this.mainAnimal.animalBody
    const [x, y] = head.frame.at
    const wet = rise(0.42, 0.3, this.storyProgress)
    if (dice() < TICK * 26 * wet) {
      const side = dice() < 0.5 ? -1 : 1
      waterEffects.splash(x + side * unit * 0.3, y, {
        count: 1.6,
        force: 210,
        wide: 0.8,
        up: Math.PI / 2 - side * mix(0.4, 1.3, dice()),
        size: 0.8,
      })
    }
    if (this.meal.eatAt({ x, y }, unit * 1.4)) {
      waterEffects.splash(x, y, { count: 9, force: 210, wide: 6 })
      waterEffects.ring(x, y, 1.6)
    }
  }

  get food(): DrawnFood[] {
    const { meal, mainAnimal, fit } = this
    return meal.served({ unit: mainAnimal.animalBody.unit, fit })
  }

  get foodPieces(): readonly FoodPiece[] {
    return this.meal.foodPieces
  }

  get bites(): number {
    return this.meal.bites
  }

  get others(): readonly Swimmer[] {
    return this.shoal.fish
  }

  private get airScale() {
    const { width, height } = this.view
    const unit = Math.max(21, 238 * fitOf(width, height) * AFTERWARDS)
    return unit / (60 * MAIN_ANIMAL.size)
  }

  private takeOff() {
    this.flight.begin(Math.max(420, CRUISE * this.fit))
    this.flight.forgetWayHome()
    this.pilot.takeOff()
    this.isLate = false
    this.startActivity('fly')
  }

  private flyIn() {
    this.growDragon()
    this.mainAnimal.animalBody.scale = this.airScale
    this.pilot.comeIn(this.scrollSpeed < (this.climbs ? 60 : -60))
    this.flight.forgetWayHome()
    this.bodyWasMovedUnseen = true
    this.unseen = -1
    this.startActivity('fly')
  }

  private growDragon() {
    this.mainAnimal.animalBody.growth = { ...DRAGON, length: this.fullLength }
  }

  private fly(scroll: number) {
    const at = this.storyProgressAt(scroll)
    const wasHome = this.activity === 'home'
    if (at < 1 && !wasHome) this.setOutForHome()
    if (at >= 1 && this.activity === 'home') this.takeOffAgain()
    this.growDragon()
    this.fitToAir()
    if (this.activity === 'home') {
      if (wasHome) this.wayHome.shift(this.scrolledPx)
      if (this.hasComeHome(at)) return
    } else this.pilot.fly()
    this.flight.pose(TICK)
    if (this.activity === 'fly') this.findAgain()
    this.pilot.flingDrops()
    this.pilot.wind()
  }

  private setOutForHome() {
    this.pilot.follow(this.scrolledPx)
    if (this.wayHome.begin(this.view.top)) this.startActivity('home')
  }

  private fitToAir() {
    const { animalBody } = this.mainAnimal
    if (this.activity === 'fly') {
      animalBody.scale += (this.airScale - animalBody.scale) * 0.009
    }
    animalBody.thickness = this.meal.appetite.size
    animalBody.windField.over(this.view)
  }

  private hasComeHome(at: number): boolean {
    if (at < 0 && this.isOutOfSight()) this.backToKoi()
    else if (this.wayHome.follow(at)) this.enterScene(1)
    else return false
    return true
  }

  private findAgain() {
    this.unseen = this.isOutOfSight() ? this.unseen + TICK : 0
    const most = this.secondsSinceScroll > RESTS ? DANCES_OUT : MOST_UNSEEN
    if (this.unseen <= most) return
    this.flyIn()
    this.flight.pose(TICK)
  }

  private isOutOfSight(): boolean {
    const { view, mainAnimal } = this
    const { spine, unit } = mainAnimal.animalBody
    return !spine.some(
      ({ x, y }) =>
        x > -unit &&
        x < view.width + unit &&
        y > view.top - unit &&
        y < view.top + view.height + unit
    )
  }

  private takeOffAgain() {
    this.flight.leaveWayHome()
    this.pilot.takeOff()
    this.startActivity('fly')
  }

  private backToKoi() {
    const { mainAnimal } = this
    mainAnimal.animalBody.growth = KOI
    mainAnimal.animalBody.thickness = 1
    mainAnimal.animalBody.scale = this.koiScale()
    this.startActivity('swim')
    this.catchUp(mainAnimal)
  }

  private wanted(): number {
    const { view, most } = this
    if (this.activity !== 'swim' || this.nearness > 0) return 0
    const gone = this.climbs
      ? this.river.bed.height - view.height - view.top
      : view.top
    if (gone < view.height * 0.7) return Math.min(1, most)
    return most
  }

  get facts() {
    const { activity: beat, bites, storyProgress: at } = this
    return { beat, bites, at, ...this.headMotion }
  }

  private get headMotion() {
    const { flight, mainAnimal } = this
    if (this.activity === 'scene') {
      const [x, y] = mainAnimal.animalBody.head.frame.at
      return { x, y, heading: 0, vx: 0, vy: 0 }
    }
    if (this.isFlying) {
      const { x, y, heading, speed } = flight
      const [vx, vy] = [Math.cos(heading) * speed, Math.sin(heading) * speed]
      return { x, y, heading, vx, vy }
    }
    const { x: vx, y: vy } = mainAnimal.swimmingBody.through
    return { ...mainAnimal.nose, heading: mainAnimal.heading, vx, vy }
  }
}

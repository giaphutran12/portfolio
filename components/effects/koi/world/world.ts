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
import {
  MOST_SLIP_PX,
  WindowLag,
} from '@/components/effects/koi/motion/window-lag'
import type { Box } from '@/components/effects/koi/shared/box'
import { TICK } from '@/components/effects/koi/shared/clock'
import type { DrawnFood, FoodPiece } from '@/components/effects/koi/shared/food'
import {
  clamp,
  mix,
  type Point,
  rise,
} from '@/components/effects/koi/shared/numbers'
import { type Dice, makeDice } from '@/components/effects/koi/shared/random'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import {
  HEADER_PX,
  type WindowView,
} from '@/components/effects/koi/shared/window-view'
import { Shoal } from '@/components/effects/koi/swimming/shoal'
import {
  type Character,
  type Pool,
  type Rush,
  Swimmer,
} from '@/components/effects/koi/swimming/swimmer'
import { River } from '@/components/effects/koi/water/river'
import { Arrival } from './arrival'
import { CRUISE, MARGIN, Pilot, PUSH, RESTS } from './pilot'

const PART = 1 / 120
/** Its size over the page, against its size in the finished pose. */
const AFTERWARDS = 0.31
/** How quickly the picture follows the scroll, a second. */
const FOLLOWING = 9
/** And how much of the story may pass in a second, however fast one scrolls. */
const FASTEST_STORY = 0.85
/** The least of the story in a tick, for one who is late. */
const LATE_STEP = 0.012
/** So many windows before the fall the koi gets ready for it. */
const APPROACH = 1.3
/** The koi may lag behind the window by this share of its height, never more. */
const SLACK = 0.15
/** The same for the koi and the sides of the window, which are softer. */
const LED = 12
/** In the water, going up: from here on down the window takes it along. */
const TAKEN_ALONG = [0.62, 0.8] as const
/** The same on a page that climbs, where up is the way of the whole story. */
const CLIMBS_ALONG = [0.4, 0.56] as const
/** The koi heeds no faster water than this, or it would swim off the top. */
const HEEDS = 1300
/**
 * More than this in one tick is no wheel but a link or a reload: so many windows
 * and at least so many pixels. The first tick of a hard flick is 1100 px.
 */
const JUMP = 3
const LEAST_JUMP = 2800
/** Most the koi changes its size in one tick. */
const GROWS = 0.04
/** Seconds out of the window, after which it comes in from the edge again. */
const MOST_UNSEEN = 0.1
/** At rest it dances out over the edge, and comes back by itself. */
const DANCES_OUT = 0.9
/** So far into the story he is a dragon, and wants what dragons eat. */
const GROWN = 0.5
const UP = -Math.PI / 2

/** What the one animal is doing. In `scene` the scroll moves it. */
export type Activity = 'swim' | 'scene' | 'fly' | 'home'

/** Where the page holds still for the scene, in page pixels. */
export interface FallStretch {
  start: number
  /** How far the reader scrolls while it holds still. */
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

/**
 * The whole story, with no page and no screen in it, so it can be tested. All
 * heights are heights in the water: while the fall holds still the page runs
 * on and the water does not, so `wet` turns one into the other.
 */
export class World {
  readonly river = new River()
  /** Where the page is empty. */
  readonly emptySpace = new EmptySpace()
  /** The one animal. It is never exchanged for another. */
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
  /** How much of the scene is behind the reader, 0 to 1, smoothed. */
  storyProgress = 0
  /** How fast the reader moves down the page, smoothed. */
  scrollSpeed = 0
  rush: Rush | null = null
  activity: Activity = 'swim'
  /** Seconds in this beat. */
  age = 0
  /** Where the reader points, on the page, or null. */
  gaze: Point | null = null
  /** The last words of the page. It flies hard round them, and over them. */
  lastWords: Point | null = null
  /** The people of the last picture, in the water. */
  people: Box | null = null
  /** The picture at the end of the page. It keeps above that. */
  floor = Number.POSITIVE_INFINITY
  most: number
  clock = 0
  /** How far the water moved with the reader in this tick. */
  carried = 0
  /** Whether the page runs so fast that the dragon dives along with it. */
  readonly dive = new ScrollDive()
  /** How far the window moved in this tick, in the water. */
  scrolledPx = 0
  private readonly water = new WindowLag()
  /** The reader jumped instead of scrolling, so the story has to leap. */
  private isCatchingUpJump = false
  /** It jumped in this very tick. */
  readerJumped = false
  readonly waterEffects: WaterEffects
  readonly dice: Dice
  /** A body was put down somewhere else, out of view. */
  bodyWasMovedUnseen = false
  /** Seconds since the reader last scrolled. */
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

  // ------------------------------------------------------------ page and water

  /** From a height on the page to a height in the water. */
  waterHeightOf(y: number): number {
    const { fallStretch } = this
    return fallStretch
      ? y - clamp(y - fallStretch.start, 0, fallStretch.travel)
      : y
  }

  /** Share of the scene at a scroll, below 0 before and above 1 after it. */
  private storyProgressAt(scroll: number): number {
    const { fallStretch } = this
    return fallStretch
      ? (scroll - fallStretch.start) / fallStretch.travel
      : Number.NEGATIVE_INFINITY
  }

  /** The reader comes to the fall from below, up the page. */
  private get climbs(): boolean {
    return (this.fallStretch?.travel ?? 0) < 0
  }

  /** Called once the river is laid and the screen is known. */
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
    for (let i = 0; i < 8; i++) mainAnimal.step(PART, this.pool())
    mainAnimal.pose(TICK)
    if (at >= 0) this.enterScene(clamp(at))
    this.shoal.stock(this.wanted(), true)
  }

  /** True when the animal flies over the page. */
  get isFlying() {
    return this.activity === 'fly' || this.activity === 'home'
  }

  /** True once when a body was put down somewhere else, out of view. */
  takeJump() {
    const was = this.bodyWasMovedUnseen
    this.bodyWasMovedUnseen = false
    return was
  }

  private startActivity(beat: Activity) {
    if (beat !== 'fly') this.pilot.land()
    this.activity = beat
    this.age = 0
  }

  /** `y` is a height in the water. */
  feed(x: number, y: number) {
    if (y > this.floor) return
    const isDragon =
      this.isFlying || (this.activity === 'scene' && this.storyProgress > GROWN)
    this.meal.drop({ x, y }, isDragon ? 'pearl' : 'grain')
  }

  /** One sixtieth of a second. `scroll` is where the reader is now. */
  tick(scroll: number) {
    const { view } = this
    const top = this.waterHeightOf(scroll)
    const scrolled = top - view.top
    view.top = top
    const isJump = Math.abs(scrolled) > Math.max(LEAST_JUMP, view.height * JUMP)
    this.scrolledPx = scrolled
    this.readerJumped = isJump
    this.dive.sense(isJump ? 0 : scrolled, TICK)
    if (this.activity !== 'scene') this.isCatchingUpJump = false
    else if (isJump) this.isCatchingUpJump = true
    const pace = isJump ? 0 : scrolled / TICK
    this.scrollSpeed += (pace - this.scrollSpeed) * 0.13
    if (Math.abs(this.scrollSpeed) < 1) this.scrollSpeed = 0
    this.secondsSinceScroll =
      Math.abs(this.scrollSpeed) > 40 ? 0 : this.secondsSinceScroll + TICK
    this.clock += TICK
    this.age += TICK
    if (this.rush) this.rush.speed *= 0.82
    /** Scrolling down is the river running faster. Everything in it goes along. */
    const isSwimming = this.activity === 'swim'
    const flood = isSwimming && !isJump ? Math.max(0, scrolled) : 0
    this.carried = this.water.follow(flood, view.height * SLACK)
    if (!isSwimming || scrolled < 0) {
      this.water.settle(0)
      this.carried = 0
    }

    this.meal.drift(this.view, this)
    this.meal.appetite.digest(TICK, view.width)
    this.fallScene.size = this.meal.appetite.size
    this.shoal.stock(this.wanted(), false)
    this.moveMainAnimal(scroll)
    if (this.isFlying) this.meal.chew(this.flight.held, this.flight.chewing)
    else this.meal.mouthfuls = []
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
      shadow: null,
    }
  }

  private moveMainAnimal(scroll: number) {
    if (this.activity === 'swim') this.swim(scroll)
    else if (this.activity === 'scene') this.playScene(scroll)
    else this.fly(scroll)
  }

  // ------------------------------------------------------------- in the water

  /** Creatures fit the screen: about half the size on a phone. */
  get fit(): number {
    return clamp(this.view.width / 1150, 0.5, 1.15)
  }

  /** How near the fall is, 0 far away to 1 right here. */
  private get nearness(): number {
    const { fallStretch, view } = this
    if (!fallStretch) return 0
    const left = Math.abs(fallStretch.start - view.top) / view.height
    return rise(APPROACH, 0.12, left)
  }

  /** It comes closer to the eye on the way to the fall. */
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
    /** After a flick away from the fall it would shrink all at once. */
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
    mainAnimal.carry(this.carried + this.takenAlong())
    const pool = this.pool()
    if (mainAnimal.outOfView(TICK, pool) > 0.2) this.catchUp(mainAnimal)
    for (let i = 0; i < 2; i++) mainAnimal.step(PART, pool)
    this.keepKoiIn()
    mainAnimal.pose(TICK)
    if (mainAnimal.ate) this.meal.fed(mainAnimal, mainAnimal.ate)
    if (at >= 0) this.enterScene(this.isOutOfSight() ? clamp(at) : 0)
  }

  /**
   * The reader goes back up. The koi swims after the window by itself, and the
   * lower it has fallen in it, the more the window takes it along.
   */
  private takenAlong(): number {
    const { mainAnimal, view, scrolledPx } = this
    if (scrolledPx >= 0 || this.readerJumped) return 0
    const [from, to] = this.climbs ? CLIMBS_ALONG : TAKEN_ALONG
    const parts = Math.ceil(-scrolledPx / 12)
    const part = -scrolledPx / parts
    let y = (mainAnimal.nose.y - (view.top - scrolledPx)) / view.height
    let along = 0
    for (let i = 0; i < parts; i++) {
      const share = rise(from, to, y)
      along -= part * share
      y += (part * (1 - share)) / view.height
    }
    return Math.min(along, scrolledPx + MOST_SLIP_PX)
  }

  /** It never swims out of the window by itself: near an edge it is held. */
  private keepKoiIn() {
    const { mainAnimal, view } = this
    const { x, y } = mainAnimal.nose
    /** To the side it wanders a little farther, and is led back softly. */
    const aside = clamp(x, LED, view.width - LED) - x
    const wide =
      this.secondsSinceScroll < RESTS
        ? clamp(x, MARGIN, view.width - MARGIN)
        : x
    const across = clamp((aside || wide - x) * 0.25, -LED, LED)
    if (across !== 0) {
      mainAnimal.swimmingBody.shift(across, 0)
      mainAnimal.animalBody.shift(across, 0)
    }
    const high = view.top + HEADER_PX + MARGIN
    /** It swims nose up, so its neck is the lower end of the head. */
    const skull =
      this.secondsSinceScroll < RESTS ? mainAnimal.length * mainAnimal.skull : 0
    const low = view.top + view.height - MARGIN - skull
    const off = clamp(y, high, low) - y
    if (off !== 0 && Math.abs(off) < view.height * 0.5) {
      mainAnimal.carry(clamp(off, -PUSH, PUSH))
    }
  }

  /** An outrun fish comes in again from below, nose up, against the water. */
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

  // ---------------------------------------------------------------- the scene

  private enterScene(at: number) {
    /** After a jump of the reader it is there already, not on its way. */
    const isFar = this.isOutOfSight()
    this.storyProgress = at
    this.fallScene.take(at, this.view.top, isFar)
    if (isFar) this.bodyWasMovedUnseen = true
    this.startActivity('scene')
  }

  /** The scroll moves it, and nothing else: on, back, or not at all. */
  private playScene(scroll: number) {
    const { fallScene, view, mainAnimal, waterEffects, dice, gaze } = this
    const at = this.storyProgressAt(scroll)
    const goal = clamp(at)
    const step = (goal - this.storyProgress) * (1 - Math.exp(-TICK * FOLLOWING))
    /** The reader has gone on without it: it hurries, behind the words. */
    this.isLate = at > 1.02 || at < -0.02
    const most = FASTEST_STORY * TICK * (this.isLate ? 2.6 : 1)
    /** No soft arrival for somebody who is late. */
    const left = goal - this.storyProgress
    const least = this.isLate ? Math.min(Math.abs(left), LATE_STEP) : 0
    const wanted = Math.sign(left) * Math.max(Math.abs(step), least)
    this.storyProgress += limitStoryStep(fallScene, this.storyProgress, {
      step: clamp(wanted, -most, most),
      isLeaping: this.isCatchingUpJump,
    })
    if (Math.abs(goal - this.storyProgress) < 1e-5) this.storyProgress = goal
    if (Math.abs(goal - this.storyProgress) < 0.01)
      this.isCatchingUpJump = false
    const look = gaze
      ? {
          x: clamp((gaze.x / view.width) * 2 - 1, -1, 1),
          y: clamp(1 - ((gaze.y - view.top) / view.height) * 2, -1, 1),
        }
      : { x: 0, y: 0 }
    fallScene.pose(this.storyProgress, TICK, { top: view.top, look })
    if (at < 0 && this.storyProgress < 0.004) {
      mainAnimal.takeOver(mainAnimal.length * 1.1)
      mainAnimal.animalBody.growth = KOI
      this.startActivity('swim')
      return
    }
    if (at >= 1 && this.storyProgress > 0.995) {
      this.takeOff()
      return
    }
    if (this.storyProgress > 0.42) return
    const [x, y] = mainAnimal.animalBody.head.frame.at
    const wet = rise(0.42, 0.3, this.storyProgress)
    if (dice() < TICK * 26 * wet) {
      const side = dice() < 0.5 ? -1 : 1
      waterEffects.splash(x + side * mainAnimal.animalBody.unit * 0.3, y, {
        count: 1.6,
        force: 210,
        wide: 0.8,
        up: Math.PI / 2 - side * mix(0.4, 1.3, dice()),
        size: 0.8,
      })
    }
    if (this.meal.eatAt({ x, y }, mainAnimal.animalBody.unit * 1.4)) {
      waterEffects.splash(x, y, { count: 9, force: 210, wide: 6 })
      waterEffects.ring(x, y, 1.6)
    }
  }

  /** Food as it is drawn: what floats about, and what is between its jaws. */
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

  /** The koi beside the one animal. */
  get others(): readonly Swimmer[] {
    return this.shoal.fish
  }

  // ------------------------------------------------------------------- flight

  /** Page pixels for one unit of the body, once it flies, as `AnimalBody.scale`. */
  private get airScale() {
    const { width, height } = this.view
    const unit = Math.max(21, 238 * fitOf(width, height) * AFTERWARDS)
    return unit / (60 * MAIN_ANIMAL.size)
  }

  private takeOff() {
    this.flight.begin(Math.max(420, CRUISE * this.fit))
    this.flight.isGoingHome = false
    this.flight.isOnFallPath = false
    this.flight.perspectiveNow = 1
    this.pilot.takeOff()
    this.isLate = false
    this.startActivity('fly')
  }

  /** The reader jumped past the fall, or left it behind. It comes in flying. */
  private flyIn() {
    const { flight, mainAnimal, scrollSpeed } = this
    const { animalBody } = mainAnimal
    animalBody.growth = { ...DRAGON, length: this.fullLength }
    animalBody.scale = this.airScale
    const isUp = scrollSpeed < (this.climbs ? 60 : -60)
    this.pilot.comeIn(isUp)
    flight.isGoingHome = false
    flight.isOnFallPath = false
    flight.perspectiveNow = 1
    this.bodyWasMovedUnseen = true
    this.unseen = -1
    this.startActivity('fly')
  }

  private fly(scroll: number) {
    const { flight, mainAnimal, view } = this
    const { animalBody } = mainAnimal
    const at = this.storyProgressAt(scroll)
    const wasHome = this.activity === 'home'
    if (at < 1 && !wasHome) {
      /** The way home is laid in the window as it is now. */
      this.pilot.follow(this.scrolledPx)
      if (this.wayHome.begin(view.top)) this.startActivity('home')
    }
    if (at >= 1 && this.activity === 'home') this.takeOffAgain()
    animalBody.growth = { ...DRAGON, length: this.fullLength }
    if (this.activity === 'fly') {
      animalBody.scale += (this.airScale - animalBody.scale) * 0.009
    }

    animalBody.thickness = this.meal.appetite.size
    this.mainAnimal.animalBody.windField.over(view)
    if (this.activity === 'home') {
      if (wasHome && this.scrolledPx !== 0) {
        this.wayHome.shift(this.scrolledPx)
      }
      if (at < 0 && this.isOutOfSight()) {
        this.backToKoi()
        return
      }
      if (this.wayHome.follow(at)) {
        this.enterScene(1)
        return
      }
    } else {
      this.pilot.fly()
    }
    flight.pose(TICK)
    if (this.activity === 'fly') this.findAgain()
    this.pilot.wind()
  }

  /** Only when the window itself changed can it be out of it for long. */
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

  // --------------------------------------------------- the last words, and home

  private takeOffAgain() {
    this.flight.leaveWayHome()
    this.pilot.takeOff()
    this.startActivity('fly')
  }

  /** Far above the fall, with the dragon out of sight: it is a koi there. */
  private backToKoi() {
    const { mainAnimal } = this
    mainAnimal.animalBody.growth = KOI
    mainAnimal.animalBody.thickness = 1
    mainAnimal.animalBody.scale = this.koiScale()
    this.startActivity('swim')
    this.catchUp(mainAnimal)
  }

  // --------------------------------------------------------------- the others

  /** One at the quiet top, more in the river, none near the fall or after. */
  private wanted(): number {
    const { view, most } = this
    if (this.activity !== 'swim' || this.nearness > 0) return 0
    const gone = this.climbs
      ? this.river.bed.height - view.height - view.top
      : view.top
    if (gone < view.height * 0.7) return Math.min(1, most)
    return most
  }

  /** For the bench and the logs. */
  get facts() {
    const { activity, isFlying, flight, mainAnimal, bites, storyProgress } =
      this
    if (activity === 'scene') {
      const [x, y] = mainAnimal.animalBody.head.frame.at
      return {
        beat: activity,
        bites,
        at: storyProgress,
        x,
        y,
        heading: 0,
        vx: 0,
        vy: 0,
      }
    }
    if (isFlying) {
      return {
        beat: activity,
        bites,
        at: storyProgress,
        x: flight.x,
        y: flight.y,
        heading: flight.heading,
        vx: Math.cos(flight.heading) * flight.speed,
        vy: Math.sin(flight.heading) * flight.speed,
      }
    }
    const { through } = mainAnimal.swimmingBody
    return {
      beat: activity,
      bites,
      at: storyProgress,
      ...mainAnimal.nose,
      heading: mainAnimal.heading,
      vx: through.x,
      vy: through.y,
    }
  }
}

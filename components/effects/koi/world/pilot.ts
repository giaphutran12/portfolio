import { Dance } from '@/components/effects/koi/dancing/dance'
import { GAPE } from '@/components/effects/koi/eating/chewing'
import {
  courseToFood,
  WHIPS,
} from '@/components/effects/koi/eating/food-planner'
import type { Meal } from '@/components/effects/koi/eating/meal'
import type { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import { DIVE_TURN, type Flight } from '@/components/effects/koi/flying/flight'
import { RoamingPath } from '@/components/effects/koi/flying/roaming-path'
import type { ScrollDive } from '@/components/effects/koi/flying/scroll-dive'
import type { FlightCourse } from '@/components/effects/koi/motion/flight-motion'
import { WindowLag } from '@/components/effects/koi/motion/window-lag'
import type { Box } from '@/components/effects/koi/shared/box'
import { TICK } from '@/components/effects/koi/shared/clock'
import {
  clamp,
  mix,
  type Point,
  rise,
} from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'
import { wayPast } from '@/components/effects/koi/shared/turn-onto'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import {
  HEADER_PX,
  type WindowView,
} from '@/components/effects/koi/shared/window-view'
import type { Swimmer } from '@/components/effects/koi/swimming/swimmer'

export const CRUISE = 330
/** One unit of its body on a desktop, where its feeding was tuned. */
const DESKTOP_UNIT = 38.5
/** The dragon moves along with the window by this share. */
const GRIP = 0.985
/** He may lag behind the window by this share of its height, never more. */
const SLACK = 0.16
/** Pixels between its face and the edge of the window, whatever happens. */
export const MARGIN = 44
/** At rest it wanders on its own, and only the neck is held, this far in. */
const LOOSE = 6
/** Seconds without scrolling, after which it is at rest. */
export const RESTS = 1.5
/** And so many until he begins to dance. */
const DANCES = 1
/** While the page moves he looks so many seconds ahead, and turns in time. */
const FORESIGHT = 0.65
/** Quickest it is pushed back in from there, in pixels a tick. */
export const PUSH = 60
/** It dives as fast as the reader goes, but never slower than this. */
const LEAST_DIVE = 330
/** In a dive the head nears its place by so many times the way left, a second. */
const NEARS = 9
/** In a dive he leans in from the side so much at most, in radians. */
const LEANS = 0.7
/** Seconds a dive may take to bring him in from outside. */
const SETTLED = 1.2
/** How much faster he flies when all of him is out of the window. */
const HURRY = 1.5
/** The jaws close on what is so near to the teeth, in units of the head. */
const BITES = 0.7
/** But only when they are so far open, or chomp already. 1 is as wide as they go. */
const BITES_FROM = 0.7
/** And the neck strikes at it from here, so fast to the side at most. */
const STRIKES = { from: 5, each: 7, most: 6.5 } as const
/** He flies slower at his feast, so that he is seen eating. */
const SAVOURS = 0.62
/** At his feast the jaws stay so far in, in shares of the shorter side. */
const FEASTS_IN = 0.36
/** And while more food waits he chews on the run. */
const CHEWS_AT = 1.3
const UP = -Math.PI / 2
const DOWN = Math.PI / 2

/** What he sees from up there: the page, the reader and the food. */
export interface PilotSurroundings {
  readonly view: WindowView
  readonly emptySpace: EmptySpace
  readonly mainAnimal: Swimmer
  readonly dive: ScrollDive
  readonly meal: Meal
  readonly waterEffects: WaterEffects
  readonly dice: Dice
  /** How big a creature is on this screen. */
  readonly fit: number
  readonly gaze: Point | null
  readonly lastWords: Point | null
  readonly people: Box | null
  /** How fast the reader moves down the page. */
  scrollSpeed: number
  /** Seconds since the reader last scrolled. */
  readonly secondsSinceScroll: number
  /** How far the window moved in this tick. */
  readonly scrolledPx: number
  /** The reader jumped in this very tick. */
  readonly readerJumped: boolean
}

/** Flies the dragon over the page: where to, how fast, and never out of sight. */
export class Pilot {
  private readonly surroundings: PilotSurroundings
  private readonly flight: Flight
  private readonly roamingPath = new RoamingPath()
  private readonly dance: Dance
  private readonly air = new WindowLag()
  /** One inward stroke after the dive, before joining the eight again. */
  private exit: (Point & { left: number }) | null = null
  /** How fast the head moves through the window in a dive, pixels a second. */
  private glide = 0
  /** Seconds in this dive and the fastest the page has run during it. */
  private diving = 0
  private peak = 0
  private wasDiving = false
  /** His head is out of the window. */
  private isOut = false
  /** Seconds since all of him is. */
  private gone = 0
  /** Seconds since a dive found him outside. Once he is in, he is held firmly. */
  private holding = 0
  /** It comes in from the edge, and nothing holds it inside yet. */
  private isEntering = false

  constructor(sky: PilotSurroundings, flight: Flight) {
    this.surroundings = sky
    this.flight = flight
    this.dance = new Dance(sky.dice)
  }

  /** A new flight begins right where he is. */
  takeOff() {
    this.exit = null
  }

  /** He is not over the page any more. */
  land() {
    this.dance.stop()
    this.wasDiving = false
    this.diving = 0
  }

  /** He comes in over the edge, where the page is empty. */
  comeIn(isUp: boolean) {
    const { flight, surroundings } = this
    const { view, emptySpace, dice } = surroundings
    const y = isUp ? view.top + view.height + 40 : view.top - 40
    const inside = isUp ? -1 : 1
    const spots = Array.from({ length: 9 }, (_, i) => {
      const x = view.width * mix(0.1, 0.9, i / 8)
      const cost = emptySpace.costAlong([
        { x, y },
        { x, y: y + inside * view.height * 0.5 },
      ])
      return { x, cost: cost + 0.12 * dice() }
    })
    const [best] = spots.toSorted((a, b) => a.cost - b.cost)
    const x = best?.x ?? view.width / 2
    const lean = x < view.width / 2 ? 0.35 : -0.35
    const heading = isUp ? UP + lean : DOWN - lean
    this.dance.stop()
    flight.enter(x, y, heading, Math.max(620, CRUISE))
    this.exit = null
    /** It needs a moment to come in from the edge. */
    this.isEntering = true
  }

  /** One tick over the page. */
  fly() {
    const { dive } = this.surroundings
    if (dive.isBusy) this.dance.stop()
    if (dive.isOn) this.diveWithPage()
    else if (dive.braking > 0) this.brake()
    else this.cruise()
    this.keepIn()
  }

  /** The usual flight: over the page, softly along with the window. */
  private cruise() {
    const { flight, air, surroundings } = this
    const { view, scrolledPx } = surroundings
    if (this.wasDiving) {
      this.wasDiving = false
      surroundings.scrollSpeed = scrolledPx / TICK
      air.settle(scrolledPx)
    }
    const along = surroundings.readerJumped
      ? scrolledPx
      : air.follow(scrolledPx, view.height * SLACK) * GRIP
    this.follow(along)
    this.biteWhatIsNear()
    if (this.isTooFastToLeaveTheDance) {
      this.danceOn(this.cruiseSpeed * SAVOURS)
      return
    }
    const course = this.chooseCourse()
    if (course) flight.step(TICK, course)
    else this.danceOn()
  }

  private get cruiseSpeed(): number {
    return CRUISE * Math.max(0.7, this.surroundings.fit)
  }

  /** At rest, with an empty mouth. */
  private get mayDance(): boolean {
    const { surroundings, flight } = this
    return surroundings.secondsSinceScroll > DANCES && !flight.chewing.isFull
  }

  /** At the pace of the dance his circles in the air are wider than the window. */
  private get isTooFastToLeaveTheDance(): boolean {
    const { dance, flight } = this
    const isFast = flight.speed > this.cruiseSpeed * HURRY
    return dance.isOn && !this.mayDance && (isFast || this.isLeaving)
  }

  private danceOn(most?: number) {
    const { flight, surroundings } = this
    const { view, emptySpace, lastWords, people, gaze } = surroundings
    this.exit = null
    this.roamingPath.rejoin()
    const floor = { view, emptySpace, lastWords, people, gaze }
    this.dance.perform(TICK, flight, floor, most)
  }

  /** It moves with the window, and so does the place it is on its way to. */
  follow(along: number) {
    if (along === 0) return
    this.flight.shift(0, along)
    this.dance.shift(along)
    if (this.exit) this.exit.y += along
  }

  /**
   * The page runs fast, and the dragon with it: head first, straight up or
   * straight down, the way the reader goes. It lives in the window now. The head flies
   * as fast as the page runs and the air takes the body back by the same amount,
   * so the head stays where it can be seen and the body streams out straight
   * behind it.
   */
  private diveWithPage() {
    const { flight, surroundings } = this
    const { dive, view, scrolledPx } = surroundings
    const { direction, power } = dive
    if (!this.wasDiving) {
      this.wasDiving = true
      this.glide = Math.sin(flight.heading) * direction * flight.speed
    }
    this.exit = null
    if (!this.diving) this.peak = 0
    this.peak = Math.max(this.peak, dive.speed)
    this.diving += TICK
    /** Let the old bend stream out behind him before he turns back across it.
     * Even a short dive should pull most of a body length through the turn. */
    const stream =
      surroundings.mainAnimal.animalBody.length *
      1.15 *
      (1 - rise(0.53, 0.8, this.diving))
    const ahead = clamp(Math.sin(flight.heading) * direction)
    const inward = flight.x < view.width / 2 ? 1 : -1
    const wanted = mix(
      flight.tightest * DIVE_TURN,
      Math.max(dive.speed, LEAST_DIVE, stream),
      ahead ** 12
    )
    const room = this.roomAside(inward)
    const lean = inward * this.leanIn(room)
    const { x } = flight
    flight.flyDive(TICK, {
      heading: direction * (DOWN - lean),
      speed: wanted,
      nimble: DIVE_TURN,
      keen: 14,
      eager: 28,
      /** On reversal he must shed the old speed before turning across the window. */
      acceleration:
        ahead === 0 && flight.speed > wanted
          ? Number.POSITIVE_INFINITY
          : this.acceleration,
      stretch: mix(0.45, 1, power),
      side: Math.sin(flight.heading) > 0 ? -inward : inward,
      jaw: 0.25,
    })
    this.follow(scrolledPx)
    const fast = Math.sin(flight.heading) * direction * flight.speed
    /** Where it would be if the air took back all of this tick. */
    const place = flight.y - direction * Math.max(0, fast) * TICK
    const left = (view.top + dive.placeIn(view.height) - place) * direction
    this.glide += (clamp(left * NEARS, -500, 3600) - this.glide) * 0.5
    const slip = Math.max(0, fast - this.glide) * TICK
    if (slip > 0) {
      /** On a slant his way across is his own: only the height is taken back. */
      const across = lean ? 0 : Math.cos(flight.heading)
      flight.shift(-across * slip, -Math.sin(flight.heading) * slip)
    }
    /** Turning at a side he flies outward: the air takes back what has no room. */
    const outward = (x - flight.x) * inward
    const spare = outward - Math.max(0, room) * NEARS * TICK
    if (spare > 0) flight.shift(inward * spare, 0)
  }

  /** What is left at the nearer side for a whole head, below 0 too near to it. */
  private roomAside(inward: number): number {
    const { flight, surroundings } = this
    const { view, mainAnimal } = surroundings
    const face = mainAnimal.animalBody.unit * 1.5
    const side = inward > 0 ? 0 : view.width
    return (flight.x - side) * inward - face - MARGIN
  }

  /** Too near to a side he slants in by himself, less and less, until he fits. */
  private leanIn(room: number): number {
    const across = Math.max(0, -room) * NEARS
    const fast = Math.max(this.flight.speed, LEAST_DIVE)
    return Math.min(LEANS, Math.asin(Math.min(1, across / fast)))
  }

  /** Only a fast flick needs a sharper change of speed, both in and out. */
  private get acceleration() {
    return Math.max(7500, this.peak * 7)
  }

  /** The page stops: one easy curve, out of the dive and into its usual way. */
  private brake() {
    this.diving = 0
    const { flight, surroundings } = this
    const { dive, scrolledPx } = surroundings
    if (!this.exit) {
      const { view } = surroundings
      this.exit = {
        left: 3.5,
        x: view.width * (flight.x < view.width / 2 ? 0.95 : 0.05),
        y: view.top + view.height * (0.5 - dive.direction * 0.22),
      }
      this.roamingPath.rejoin()
    }
    this.follow(scrolledPx)
    const cruise = this.cruiseSpeed
    const { x, y } = this.exit
    flight.flyDive(TICK, {
      heading: Math.atan2(y - flight.y, x - flight.x),
      speed: cruise,
      nimble: 1.85,
      keen: 4,
      eager: 9,
      acceleration: this.acceleration,
      stretch: 0,
      side: Math.sign(flight.turnSpeed) || 1,
      jaw: 0.4,
    })
    this.glide += (cruise - this.glide) * 0.2
    const slip = Math.max(0, flight.speed - this.glide) * TICK
    flight.shift(
      -Math.cos(flight.heading) * slip,
      -Math.sin(flight.heading) * slip
    )
  }

  /**
   * He may swim out over the edge and comes round by himself: nothing ever
   * pushes him. Only when all of him is gone does he turn for home, see `roam`.
   */
  private noteWhetherOutside() {
    const { flight, surroundings } = this
    const { view, mainAnimal } = surroundings
    const isIn = ({ x, y }: Point) =>
      x > 0 &&
      x < view.width &&
      y > view.top + HEADER_PX &&
      y < view.top + view.height
    this.isOut = !isIn(flight.jawTips)
    this.gone =
      this.isOut && !mainAnimal.animalBody.spine.some(isIn)
        ? this.gone + TICK
        : 0
    this.holding = 0
  }

  /** In a dive the head keeps its height in the window. Sideways nothing holds it. */
  private keepIn() {
    const { flight, surroundings } = this
    const { view, mainAnimal, dive } = surroundings
    if (!(dive.isOn || this.isEntering)) {
      this.noteWhetherOutside()
      return
    }
    this.isOut = false
    this.gone = 0
    const isResting = surroundings.secondsSinceScroll > RESTS
    const margin = isResting ? LOOSE : MARGIN
    /** Turning round in a dive, it would slip under the bar of the page. */
    const roof = dive.isBusy ? HEADER_PX + MARGIN / 2 : margin
    const face = isResting ? 0 : mainAnimal.animalBody.unit * 1.5
    const fy = flight.y + Math.sin(flight.heading) * face
    const back = (a: number, b: number, low: number, high: number) =>
      Math.max(0, low - Math.min(a, b)) - Math.max(0, Math.max(a, b) - high)
    const low = view.top + view.height - margin
    const dy = back(flight.y, fy, view.top + roof, low)
    if (dy === 0) {
      this.holding = SETTLED
      this.isEntering = false
      return
    }
    if (this.isEntering && !dive.isOn) return
    this.isEntering = false
    /** Taken by surprise outside, he comes in softly. */
    this.holding += TICK
    const most = PUSH * mix(0.06, 1, rise(0.1, SETTLED, this.holding))
    flight.shift(0, clamp(dy, -most, most))
  }

  /** Wind runs along its flanks when it is fast. */
  wind() {
    const { flight, surroundings } = this
    const { view, waterEffects, dice } = surroundings
    const fast = rise(560, 1300, flight.speed)
    if (dice() > TICK * 22 * fast) return
    const side = (dice() - 0.5) * 260 * surroundings.fit
    const back = dice() * 420
    const { heading } = flight
    const x = flight.x - Math.cos(heading) * back - Math.sin(heading) * side
    const y = flight.y - Math.sin(heading) * back + Math.cos(heading) * side
    if (y < view.top - 100 || y > view.top + view.height + 100) return
    waterEffects.streak(x, y, heading, mix(60, 190, dice()) * mix(0.6, 1, fast))
  }

  /** Over the page: food first, else long curves through the window. */
  private chooseCourse(): FlightCourse | null {
    const { flight, surroundings } = this
    const { view, scrollSpeed, gaze } = surroundings
    const food = this.goForFood()
    if (food) {
      this.exit = null
      this.dance.stop()
      return food
    }
    const cruise = this.cruiseSpeed
    const look = gaze ? { look: gaze } : {}
    if (this.mayDance) return null
    this.dance.stop()
    if (this.gone > 0 || this.isOut || this.isLeaving) {
      this.exit = null
      return this.comeBack(this.gone > 0 ? cruise * HURRY : cruise)
    }
    if (this.exit) {
      this.exit.left -= TICK
      /** Leave the stroke before the target falls inside the turning circle. */
      const radius = Math.min(cruise * 0.6, view.width * 0.28)
      const dx = this.exit.x - flight.x
      const dy = this.exit.y - flight.y
      if (this.exit.left > 0 && Math.hypot(dx, dy) > radius * 0.8) {
        return {
          heading: surroundings.emptySpace.steer(
            flight,
            Math.atan2(dy, dx),
            flight.speed / radius
          ),
          speed: cruise,
          radius,
          steady: 0.85,
        }
      }
      this.exit = null
    }
    const goal = this.roamingPath.ahead(flight, view, TICK, surroundings)
    const wish = Math.atan2(goal.y - flight.y, goal.x - flight.x)
    const vx = Math.cos(wish)
    const vy = Math.sin(wish) + clamp(scrollSpeed / 2400, -0.35, 0.35)
    return {
      heading: surroundings.emptySpace.steer(
        flight,
        Math.atan2(vy, vx),
        flight.speed / flight.radius
      ),
      steady: 0.6,
      speed:
        cruise * this.roamingPath.tempo +
        Math.min(90, Math.abs(scrollSpeed) * 0.1),
      ...look,
    }
  }

  /** On this course he will soon be out of the window. */
  private get isLeaving(): boolean {
    const { flight, surroundings } = this
    const { view } = surroundings
    const far = flight.speed * FORESIGHT
    const x = flight.x + Math.cos(flight.heading) * far
    const y = flight.y + Math.sin(flight.heading) * far - view.top
    return x < 0 || x > view.width || y < 0 || y > view.height
  }

  /** From outside he turns to the middle of the window. */
  private comeBack(speed: number): FlightCourse {
    const { flight, surroundings } = this
    const { view } = surroundings
    const x = view.width / 2 - flight.x
    const y = view.top + view.height / 2 - flight.y
    return { heading: Math.atan2(y, x), steady: 1, speed }
  }

  /** How fast the neck reaches aside for food right before the jaws. */
  private strikeAt(maw: Point): number {
    const { flight, surroundings } = this
    const { unit } = surroundings.mainAnimal.animalBody
    const cos = Math.cos(flight.heading)
    const sin = Math.sin(flight.heading)
    for (const { x, y } of surroundings.meal.foodPieces) {
      const dx = x - maw.x
      const dy = y - maw.y
      const ahead = dx * cos + dy * sin
      const aside = dy * cos - dx * sin
      if (ahead < -unit * 0.3 || ahead > unit * STRIKES.from) continue
      if (Math.abs(aside) > unit * 1.6) continue
      return clamp(
        aside * STRIKES.each,
        -unit * STRIKES.most,
        unit * STRIKES.most
      )
    }
    return 0
  }

  private biteWhatIsNear() {
    const { flight, surroundings } = this
    const { meal, mainAnimal } = surroundings
    const { unit } = mainAnimal.animalBody
    const isAgape =
      flight.chewing.isFull ||
      mainAnimal.animalBody.head.jaw > GAPE * BITES_FROM
    const caught = isAgape
      ? meal.eatAt(flight.betweenJaws, unit * BITES + 6)
      : 0
    flight.chewing.isMore = meal.foodPieces.some(({ isEaten }) => !isEaten)
    if (caught > 0) flight.chewing.start(caught)
    flight.chewing.strike = this.strikeAt(flight.betweenJaws)
  }

  /** Food in the air: one turn, one rush, one bite. */
  private goForFood(): FlightCourse | null {
    const { flight, surroundings } = this
    const { meal, view, mainAnimal } = surroundings
    const { jawTips, betweenJaws, heading } = flight
    const radiusPx = flight.radiusWhen(WHIPS)
    const course = courseToFood({
      motion: flight,
      foodPieces: meal.foodPieces,
      view,
      neck: Math.hypot(jawTips.x - flight.x, jawTips.y - flight.y),
      aside:
        (betweenJaws.y - flight.y) * Math.cos(heading) -
        (betweenJaws.x - flight.x) * Math.sin(heading),
      radiusPx,
      size: Math.min(1, mainAnimal.animalBody.unit / DESKTOP_UNIT),
    })
    return flight.chewing.isFull ? this.savour(course, radiusPx) : course
  }

  /** With his mouth full he goes on to the next piece, or slowly straight on. */
  private savour(next: FlightCourse | null, radius: number): FlightCourse {
    const { cruiseSpeed, flight } = this
    const { view } = this.surroundings
    if (!next)
      return {
        heading: wayPast(
          { ...flight.jawTips, heading: flight.heading },
          view,
          Math.min(view.width, view.height) * FEASTS_IN
        ),
        steady: 1,
        speed: cruiseSpeed * SAVOURS,
        radius,
        nimble: WHIPS,
      }
    return {
      ...next,
      radius,
      speed: Math.min(next.speed, cruiseSpeed * CHEWS_AT),
    }
  }
}

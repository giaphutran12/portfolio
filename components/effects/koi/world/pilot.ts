import { Dance } from '@/components/effects/koi/dancing/dance'
import { GAPE } from '@/components/effects/koi/eating/chewing'
import {
  courseToFood,
  WHIPS,
} from '@/components/effects/koi/eating/food-planner'
import type { Flight } from '@/components/effects/koi/flying/flight'
import { RoamingPath } from '@/components/effects/koi/flying/roaming-path'
import type { FlightCourse } from '@/components/effects/koi/motion/flight-motion'
import { WindowLag } from '@/components/effects/koi/motion/window-lag'
import { TICK } from '@/components/effects/koi/shared/clock'
import {
  clamp,
  DOWN,
  mix,
  type Point,
  rise,
  UP,
} from '@/components/effects/koi/shared/numbers'
import { wayPast } from '@/components/effects/koi/shared/turn-onto'
import { Diving } from './diving'
import { InwardStroke } from './inward-stroke'
import { StayingInWindow } from './staying-in-window'
import type { World } from './world'

export const CRUISE = 330
/** One unit of its body on a desktop, where its feeding was tuned. */
const DESKTOP_UNIT = 38.5
/** The dragon moves along with the window by this share. */
const GRIP = 0.985
/** He may lag behind the window by this share of its height, never more. */
const SLACK = 0.16
/** So many seconds without scrolling until he begins to dance. */
const DANCES = 1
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

/** Flies the dragon over the page: where to, how fast, and never out of sight. */
export class Pilot {
  private readonly world: World
  private readonly flight: Flight
  private readonly roamingPath = new RoamingPath()
  private readonly dance: Dance
  private readonly air = new WindowLag()
  private readonly diving: Diving
  private readonly inWindow: StayingInWindow
  private readonly inwardStroke: InwardStroke

  constructor(world: World, flight: Flight) {
    this.world = world
    this.flight = flight
    this.dance = new Dance(world.dice)
    this.diving = new Diving(world, flight)
    this.inWindow = new StayingInWindow(world, flight)
    this.inwardStroke = new InwardStroke(flight)
  }

  /** A new flight begins right where he is. */
  takeOff() {
    this.inwardStroke.end()
  }

  /** He is not over the page any more. */
  land() {
    this.dance.stop()
    this.diving.forget()
  }

  /** He comes in over the edge, where the page is empty. */
  comeIn(isUp: boolean) {
    const { flight, world } = this
    const { view } = world
    const y = isUp ? view.top + view.height + 40 : view.top - 40
    const x = this.emptiestWayIn(y, isUp ? -1 : 1)
    const lean = x < view.width / 2 ? 0.35 : -0.35
    const heading = isUp ? UP + lean : DOWN - lean
    this.dance.stop()
    this.inwardStroke.end()
    flight.enter(x, y, heading, Math.max(620, CRUISE))
    this.inWindow.enter()
  }

  private emptiestWayIn(y: number, inward: number): number {
    const { view, emptySpace, dice } = this.world
    const ways = Array.from({ length: 9 }, (_, i) => {
      const x = view.width * mix(0.1, 0.9, i / 8)
      const cost = emptySpace.costAlong([
        { x, y },
        { x, y: y + inward * view.height * 0.5 },
      ])
      return { x, cost: cost + 0.12 * dice() }
    })
    const [best] = ways.toSorted((a, b) => a.cost - b.cost)
    return best?.x ?? view.width / 2
  }

  /** One tick over the page. */
  fly() {
    const { dive } = this.world
    if (dive.isBusy) this.dance.stop()
    if (dive.isOn) this.diveWithPage()
    else if (dive.braking > 0) this.brake()
    else this.cruise()
    this.inWindow.step()
  }

  private diveWithPage() {
    this.inwardStroke.end()
    this.diving.withPage()
  }

  /** The usual flight: over the page, softly along with the window. */
  private cruise() {
    this.driftWithWindow()
    this.biteWhatIsNear()
    if (this.isTooFastToLeaveTheDance) {
      this.danceOn(this.cruiseSpeed * SAVOURS)
      return
    }
    const course = this.chooseCourse()
    if (course) this.flight.step(TICK, course)
    else this.danceOn()
  }

  private driftWithWindow() {
    const { air, world } = this
    const { view, scrolledPx, readerJumped } = world
    if (this.diving.hasJustEnded()) {
      world.scrollSpeed = scrolledPx / TICK
      air.settle(scrolledPx)
    }
    this.follow(
      readerJumped
        ? scrolledPx
        : air.follow(scrolledPx, view.height * SLACK) * GRIP
    )
  }

  private get cruiseSpeed(): number {
    return CRUISE * Math.max(0.7, this.world.fit)
  }

  /** At rest, with an empty mouth. */
  private get mayDance(): boolean {
    const { world, flight } = this
    return world.secondsSinceScroll > DANCES && !flight.chewing.isFull
  }

  /** At the pace of the dance his circles in the air are wider than the window. */
  private get isTooFastToLeaveTheDance(): boolean {
    const { dance, flight } = this
    const isFast = flight.speed > this.cruiseSpeed * HURRY
    return dance.isOn && !this.mayDance && (isFast || this.inWindow.isLeaving)
  }

  private danceOn(most?: number) {
    const { flight, world } = this
    this.inwardStroke.end()
    this.roamingPath.rejoin()
    this.dance.perform(TICK, flight, world, most)
  }

  /** It moves with the window, and so does the place it is on its way to. */
  follow(along: number) {
    if (along === 0) return
    this.flight.shift(0, along)
    this.dance.shift(along)
    this.inwardStroke.shift(along)
  }

  /** The page stops: one easy curve, out of the dive and into its usual way. */
  private brake() {
    const { inwardStroke, world } = this
    if (!inwardStroke.isOn) {
      inwardStroke.begin(world.view, world.dive.direction)
      this.roamingPath.rejoin()
    }
    this.follow(world.scrolledPx)
    this.diving.brake(inwardStroke.heading, this.cruiseSpeed)
  }

  /** Wind runs along its flanks when it is fast. */
  wind() {
    const { flight, world } = this
    const { view, waterEffects, dice } = world
    const fast = rise(560, 1300, flight.speed)
    if (dice() > TICK * 22 * fast) return
    const side = (dice() - 0.5) * 260 * world.fit
    const back = dice() * 420
    const { heading } = flight
    const x = flight.x - Math.cos(heading) * back - Math.sin(heading) * side
    const y = flight.y - Math.sin(heading) * back + Math.cos(heading) * side
    if (y < view.top - 100 || y > view.top + view.height + 100) return
    waterEffects.streak(x, y, heading, mix(60, 190, dice()) * mix(0.6, 1, fast))
  }

  /** Over the page: food first, else long curves through the window. */
  private chooseCourse(): FlightCourse | null {
    const food = this.goForFood()
    if (food) {
      this.inwardStroke.end()
      this.dance.stop()
      return food
    }
    if (this.mayDance) return null
    this.dance.stop()
    return this.turnBack() ?? this.strokeInward() ?? this.roam()
  }

  private turnBack(): FlightCourse | null {
    const { inWindow, cruiseSpeed } = this
    if (!inWindow.mustTurnBack) return null
    this.inwardStroke.end()
    return inWindow.courseBack(
      inWindow.isAllGone ? cruiseSpeed * HURRY : cruiseSpeed
    )
  }

  private strokeInward(): FlightCourse | null {
    const { view, emptySpace } = this.world
    return this.inwardStroke.course(this.cruiseSpeed, view, emptySpace)
  }

  /** Long curves through the window, a little the way the reader goes. */
  private roam(): FlightCourse {
    const { flight, roamingPath, world } = this
    const { view, scrollSpeed, gaze, emptySpace } = world
    const goal = roamingPath.ahead(flight, view, TICK, world)
    const wish = Math.atan2(goal.y - flight.y, goal.x - flight.x)
    const vx = Math.cos(wish)
    const vy = Math.sin(wish) + clamp(scrollSpeed / 2400, -0.35, 0.35)
    return {
      heading: emptySpace.steer(
        flight,
        Math.atan2(vy, vx),
        flight.speed / flight.radius
      ),
      steady: 0.6,
      speed:
        this.cruiseSpeed * roamingPath.tempo +
        Math.min(90, Math.abs(scrollSpeed) * 0.1),
      ...(gaze ? { look: gaze } : {}),
    }
  }

  /** How fast the neck reaches aside for food right before the jaws. */
  private strikeAt(maw: Point): number {
    const { flight, world } = this
    const { unit } = world.mainAnimal.animalBody
    const cos = Math.cos(flight.heading)
    const sin = Math.sin(flight.heading)
    for (const { x, y } of world.meal.foodPieces) {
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
    const { flight, world } = this
    const { meal, mainAnimal } = world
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
    const { flight, world } = this
    const { meal, view, mainAnimal } = world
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
    const { view } = this.world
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

import {
  type FlightCourse,
  type Motion,
  stepFlight,
} from '@/components/effects/koi/motion/flight-motion'

import type { FoodPiece } from '@/components/effects/koi/shared/food'
import {
  mix,
  type Point,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'

import { GAPE } from './chewing'

/** What it has to know before it decides how to reach a piece of food. */
export interface FoodSituation {
  motion: Motion
  foodPieces: readonly FoodPiece[]
  view: { width: number; height: number; top: number }
  /** How fast the page carries it along, pixels a second down the page. */
  carried: number
  /** The jaws are so far before the place that flies. */
  neck: number
  /** And so far to the right of its way. The way has to pass beside the food. */
  aside: number
  /** His head is out of the window. */
  isOut: boolean
  /** They close on food this near. */
  reach: number
  /** Its own body, from the head to the tail. */
  body: readonly Point[]
  /** How big it is, 1 on a desktop. All its distances go with that. */
  size: number
}

/** One way to a piece of food: fly on a little, then one turn, then the bite. */
interface Approach {
  side: 1 | -1
  /** Seconds it flies on before it turns. */
  wait: number
  /** How far it swings out to the other side while it does, in radians. */
  swing: number
  gait: Gait
}

interface Gait {
  speed: number
  radius: number
  /** Slow and narrow is for the last resort. */
  price: number
}

interface Plan extends Approach {
  crumb: FoodPiece
  /** The course it flew when it decided. */
  from: number
  age: number
  /** Seconds until the bite, as it was thought out. */
  due: number
  /** It has the food before it now, and only corrects its course. */
  isOn: boolean
}

interface Flown {
  way: Approach
  crumb: FoodPiece
  cost: number
  time: number
  end: Motion
  track: Point[]
}

const GAITS = [
  { speed: 370, radius: 158, price: 0 },
  { speed: 250, radius: 108, price: 0.35 },
] as const satisfies readonly Gait[]
/** How much slower a smaller one flies. */
const SLOWER = 0.75
const WAITS = [0, 0.15, 0.3, 0.5, 0.75, 1.05, 1.4, 1.8, 2.3] as const
const SWINGS = [0, 0.6] as const
const SIDES = [1, -1] as const
const STEP = 1 / 30
const LONGEST = 5.5
const DEGREE = Math.PI / 180
/** Turning one way between two bites: dear from here, and never so far. */
const MUCH_TURNING = 170 * DEGREE
const MOST_TURNING = 240 * DEGREE
/** And here it stops turning, if a flight did not go as it was thought out. */
const LAST_TURNING = 252 * DEGREE
/** Seconds until it has forgotten most of a turn. */
const UNWINDS = 4
/** Food so near and so well ahead needs no more thought. */
const AHEAD = 0.55
/** A loop of its own body shorter than this looks like a ring, in pixels. */
const RING = 1800
/** The narrow gait is for small corrections, not for going round. */
const NARROW_TURN = 130 * DEGREE
/** So many ways are tested for rings, the cheapest first. */
const MOST_TESTED = 160
/** Pieces so close together are one mouthful. */
const HANDFUL = 34
/** A new plan has to be so much better before it gives up the old one. */
const LOYAL = 0.7
/** So many pieces it weighs against each other, the handiest ones. */
const MOST_CHOICES = 4
/** With the food straight ahead he races to it, so much faster. */
const DASH = 1.4
/** Just before the food it leaps at it, so much faster. */
const LUNGE = 0.9
/** Seconds of flying on until it may turn as it likes again. */
const FORGETS = 0.9
/** Food lies in the air for a moment before it looks up. */
const NOTICES = 0.2

/** The same animal, smaller, turns in a smaller circle and flies slower. */
const paced = ({ speed, radius, price }: Gait, size: number): Gait => ({
  speed: speed * size ** SLOWER,
  radius: radius * size,
  price,
})

/** Where to fly to, so that the jaws come to the food and not the brow. */
const beside = (
  { x, y }: Point,
  { heading }: Motion,
  aside: number
): Point => ({
  x: x + Math.sin(heading) * aside,
  y: y - Math.cos(heading) * aside,
})

const middleOf = (
  crumb: FoodPiece,
  crumbs: readonly FoodPiece[],
  size: number
): Point => {
  let x = 0
  let y = 0
  let count = 0
  for (const other of crumbs) {
    if (Math.hypot(other.x - crumb.x, other.y - crumb.y) > HANDFUL * size)
      continue
    x += other.x
    y += other.y
    count += 1
  }
  return count > 0 ? { x: x / count, y: y / count } : crumb
}

/** What a piece costs at a glance: how far, and how far round. */
function glance(
  { x, y }: Point,
  heading: number,
  crumb: Point,
  size: number
): number {
  const far = Math.hypot(crumb.x - x, crumb.y - y)
  const way = Math.atan2(crumb.y - y, crumb.x - x)
  const turn = Math.abs(turnBetween(heading, way))
  const { speed } = paced(GAITS[0], size)
  return far / speed + turn * 0.45 + rise(300, 60, far / size) * turn * 0.5
}

/** The pieces worth a thought: one of each handful, the handiest first. */
function handy({ foodPieces, motion, size }: FoodSituation): FoodPiece[] {
  const cost = (crumb: FoodPiece) => glance(motion, motion.heading, crumb, size)
  const kept: FoodPiece[] = []
  for (const crumb of foodPieces.toSorted((a, b) => cost(a) - cost(b))) {
    const isNear = kept.some(
      ({ x, y }) => Math.hypot(crumb.x - x, crumb.y - y) < HANDFUL * size * 0.7
    )
    if (!isNear) kept.push(crumb)
    if (kept.length === MOST_CHOICES) break
  }
  return kept
}

/**
 * How the dragon eats. It never chases food round and round: it thinks of a few
 * dozen ways to reach it, flies each of them in its head with its own weight
 * and speed, and takes the best one to the end. Food too close beside it is
 * passed, and taken on one wide turn back.
 */
export class FoodPlanner {
  private plan: Plan | null = null
  /** How far it has turned since the last bite, and the ends of that. */
  private turned = 0
  private low = 0
  private high = 0
  private heading: number | null = null
  /** How far it is wound up one way, over the last few seconds. */
  private wound = 0
  private known = 0
  private rest = 0

  /** It has eaten: a new account of its turning begins. */
  bit() {
    this.forget()
    this.drop()
  }

  /** The piece it wanted is gone, eaten or not. It may think again at once. */
  private drop() {
    this.plan = null
    this.rest = 0
  }

  private idle = 0

  private forget() {
    this.turned = 0
    this.low = 0
    this.high = 0
  }

  private count(heading: number) {
    if (this.heading !== null) {
      const turn = turnBetween(this.heading, heading)
      this.turned += turn
      this.wound += turn
      this.low = Math.min(this.low, this.turned)
      this.high = Math.max(this.high, this.turned)
    }
    this.heading = heading
  }

  /** The course to the next piece, or null when there is nothing to eat. */
  course(seconds: number, table: FoodSituation): FlightCourse | null {
    const { motion, view } = table
    const foodPieces = table.foodPieces.filter(
      ({ isEaten, age, y }) =>
        !isEaten &&
        age >= NOTICES &&
        y > view.top - 30 &&
        y < view.top + view.height + 60
    )
    this.count(motion.heading)
    if (table.foodPieces.every(({ isEaten }) => isEaten)) this.forget()
    if (foodPieces.length === 0) {
      this.plan = null
      this.known = 0
      return null
    }
    this.wound *= Math.exp(-seconds / UNWINDS)
    this.decide(seconds, { ...table, foodPieces })
    const course = this.plan && this.follow(this.plan, table, foodPieces)
    if (course && !this.isTooMuch(course)) {
      this.idle = 0
      return course
    }
    /** After a while without a turn, or a trip outside, no turn is a ring. */
    this.idle += table.isOut ? seconds * 3 : seconds
    if (this.idle > FORGETS) {
      this.idle = 0
      this.forget()
    }
    /** Out of the window it never flies on: it comes back first. */
    return table.isOut ? null : straight(motion)
  }

  /** The last word: past this it flies on, whatever it had in mind. */
  private isTooMuch({ turnToMake = 0 }: FlightCourse): boolean {
    if (this.high - this.low < LAST_TURNING) return false
    const isOn =
      turnToMake > 0 ? this.turned >= this.high : this.turned <= this.low
    if (isOn) this.drop()
    return isOn
  }

  private decide(seconds: number, table: FoodSituation) {
    const { foodPieces, motion } = table
    this.rest = Math.max(0, this.rest - seconds)
    if (this.plan && !foodPieces.includes(this.plan.crumb)) this.drop()
    const { plan } = this
    if (plan) plan.age += seconds
    const isNew = foodPieces.length > this.known
    const isLate = plan && plan.age > plan.due + 0.7
    const isPast =
      plan?.isOn &&
      Math.abs(turnBetween(motion.heading, this.wayTo(plan.crumb, table))) > 1.3
    const isStuck = !plan || isLate || isPast
    if (!(isStuck || isNew) || this.rest > 0) return
    this.known = foodPieces.length
    this.rest = 0.3
    const best = this.think(table, isStuck ? null : plan)
    if (!best) return
    const { way, crumb, time } = best
    this.plan = {
      ...way,
      crumb,
      from: motion.heading,
      age: 0,
      due: time,
      isOn: false,
    }
  }

  private wayTo({ x, y }: Point, { motion }: FoodSituation): number {
    return Math.atan2(y - motion.y, x - motion.x)
  }

  private follow(
    plan: Plan,
    table: FoodSituation,
    crumbs: readonly FoodPiece[]
  ): FlightCourse | null {
    const { motion, neck, size, aside } = table
    const food = beside(middleOf(plan.crumb, crumbs, size), motion, aside)
    const far =
      (Math.hypot(plan.crumb.x - motion.x, plan.crumb.y - motion.y) - neck) /
      size
    const near = rise(300, 160, far)
    const lunges = rise(130, 40, far)
    const course = steer(plan, motion, food, plan.age, plan.from)
    if (course.isOn) plan.isOn = true
    const dash = course.isOn
      ? rise(0.4, 0.1, Math.abs(course.off)) * rise(190, 420, far)
      : 0
    return {
      heading: course.heading,
      turnToMake: course.off,
      speed:
        plan.gait.speed * (mix(1, 0.8, near) + LUNGE * lunges + DASH * dash),
      radius: plan.gait.radius,
      steady: 1,
      jaw: rise(280, 110, far) * GAPE,
      look: plan.crumb,
      hungry: rise(300, 130, far),
    }
  }

  /** The best way to the best first piece. `held` is the plan it has already. */
  private think(table: FoodSituation, held: Plan | null): Flown | null {
    const flown: Flown[] = []
    let own: Flown | null = null
    for (const crumb of handy(table)) {
      for (const gait of GAITS.map((one) => paced(one, table.size))) {
        for (const side of SIDES) {
          for (const wait of WAITS) {
            for (const swing of wait >= 0.3 ? SWINGS : [0]) {
              const way = { side, wait, swing, gait }
              const one = this.imagine(way, crumb, table)
              if (one) flown.push(one)
            }
          }
        }
      }
    }
    if (held) {
      const { side, swing, gait } = held
      const wait = Math.max(0, held.wait - held.age)
      own = this.imagine({ side, swing, gait, wait }, held.crumb, table)
    }
    flown.sort((a, b) => a.cost - b.cost)
    let best: Flown | null = null
    for (const one of flown.slice(0, MOST_TESTED)) {
      if (best && one.cost >= best.cost) break
      const cost = one.cost + ringCost(one.track, table.body, table.size)
      if (!best || cost < best.cost) best = { ...one, cost }
    }
    if (own && best && held && best.cost > own.cost * LOYAL) return null
    return best
  }

  /** Flies one way ahead of time. Null when it does not end in a bite. */
  private imagine(
    way: Approach,
    crumb: FoodPiece,
    table: FoodSituation
  ): Flown | null {
    const { view, carried, neck, aside, reach, foodPieces, size } = table
    const motion = { ...table.motion }
    const start = middleOf(crumb, foodPieces, size)
    const from = motion.heading
    const track: Point[] = [{ x: motion.x, y: motion.y }]
    let { turned, low, high } = this
    let outside = 0
    let isOn = false
    for (let time = 0; time < LONGEST; time += STEP) {
      const food = { x: start.x, y: start.y + crumb.vy * time }
      const goal = beside(food, motion, aside)
      const course = steer({ ...way, isOn }, motion, goal, time, from)
      isOn ||= course.isOn
      const was = motion.heading
      if (way.gait.price > 0 && Math.abs(was - from) > NARROW_TURN) return null
      stepFlight(motion, STEP, {
        off: course.off,
        speed: way.gait.speed,
        radius: way.gait.radius,
      })
      motion.y += carried * STEP
      turned += motion.heading - was
      low = Math.min(low, turned)
      high = Math.max(high, turned)
      if (high - low > MOST_TURNING) return null
      const cos = Math.cos(motion.heading)
      const sin = Math.sin(motion.heading)
      const x = motion.x + cos * neck - sin * aside
      const y = motion.y + sin * neck + cos * aside
      track.push({ x: motion.x, y: motion.y })
      const top = view.top + carried * time
      if (x < 0 || x > view.width || y < top || y > top + view.height) {
        outside += STEP
      }
      if (Math.hypot(food.x - x, food.y - y) < reach * 0.8) {
        const much = Math.max(0, high - low - MUCH_TURNING)
        const winding = Math.abs(this.wound + turned - this.turned)
        const cost =
          time +
          way.gait.price +
          way.swing * 0.3 +
          outside * 1.4 +
          much * 2.4 +
          Math.max(0, winding - MUCH_TURNING) * 1.2 +
          this.after(crumb, motion, table)
        return { way, crumb, cost, time, end: motion, track }
      }
    }
    return null
  }

  /** What the rest of the meal costs from there, nearest piece first. */
  private after(
    eaten: FoodPiece,
    end: Motion,
    { foodPieces, reach, size }: FoodSituation
  ): number {
    const left = foodPieces.filter(
      (crumb) =>
        crumb !== eaten &&
        Math.hypot(crumb.x - eaten.x, crumb.y - eaten.y) > reach
    )
    let { x, y, heading } = end
    let cost = 0
    while (left.length > 0) {
      let least = Number.POSITIVE_INFINITY
      let next = 0
      for (const [i, crumb] of left.entries()) {
        const price = glance({ x, y }, heading, crumb, size)
        if (price < least) {
          least = price
          next = i
        }
      }
      const [crumb] = left.splice(next, 1)
      if (!crumb) break
      heading = Math.atan2(crumb.y - y, crumb.x - x)
      x = crumb.x
      y = crumb.y
      cost += least
    }
    return cost * 0.7
  }
}

const straight = (motion: Motion): FlightCourse => ({
  heading: motion.heading,
  turnToMake: 0,
  speed: 340,
  steady: 1,
})

/**
 * Where to steer on this way at this moment. `off` is how far it still has to
 * turn, on the side it chose, even if the other side were shorter.
 */
function steer(
  { side, wait, swing, isOn }: Approach & { isOn: boolean },
  motion: Motion,
  food: Point,
  age: number,
  from: number
): { heading: number; off: number; isOn: boolean } {
  const way = Math.atan2(food.y - motion.y, food.x - motion.x)
  if (age < wait) {
    const out = from - side * swing
    return {
      heading: out,
      off: turnBetween(motion.heading, out),
      isOn: false,
    }
  }
  const off = turnBetween(motion.heading, way)
  if (isOn || Math.abs(off) < AHEAD) return { heading: way, off, isOn: true }
  const round = Math.sign(off) === side ? off : off + side * Math.PI * 2
  return { heading: way, off: round, isOn: false }
}

/**
 * Dear when the way crosses the body, or itself, so soon that it closes a small
 * ring. The smaller the ring, the dearer.
 */
function ringCost(
  track: readonly Point[],
  body: readonly Point[],
  size: number
): number {
  const ring = RING * size
  const line: Point[] = []
  for (let i = track.length - 1; i > 0; i -= 3) line.push(track[i] as Point)
  const flown = line.length
  for (let i = 0; i < body.length; i += 5) line.push(body[i] as Point)
  let least = ring
  for (let i = 1; i < flown; i++) {
    const a = line[i - 1] as Point
    const b = line[i] as Point
    let far = 0
    for (let k = i + 1; k < line.length; k++) {
      const c = line[k - 1] as Point
      const d = line[k] as Point
      far += Math.hypot(d.x - c.x, d.y - c.y)
      if (far >= least) break
      if (k > i + 2 && crosses(a, b, c, d)) least = far
    }
  }
  return least < ring ? 1.2 + 8 * (1 - least / ring) : 0
}

export function crosses(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x))
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)
}

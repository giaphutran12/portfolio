import type { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import {
  type AreaClaims,
  type FlyingArea,
  flyingAreaFor,
  lastWordsInWindow,
} from '@/components/effects/koi/flying/flying-area'
import type {
  FlightCourse,
  Motion,
} from '@/components/effects/koi/motion/flight-motion'
import {
  clamp,
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'
import type { WindowView } from '@/components/effects/koi/shared/window-view'
import { FINALE, type Move, SHOW, type Spot } from './dance-moves'
import { Chase, steering } from './pearl-chase'
import { PearlLine } from './pearl-path'

/** After so many moves he holds a pose. */
const MOVES_IN_A_ROW = 2
/** The pose: slow, in an easy bend, with his jaws open. He never stops. */
const POSE = { seconds: 1.3, speed: 0.65, turn: 1.3, jaw: 0.75 } as const
/** He poses so far above or below the last words, and never over them. */
const BESIDE_WORDS = 0.32
const OFF_WORDS = 0.14
/** Against his usual speed: the least he flies in a move. */
const LEAST_SPEED = 1.05
/** And how fast he comes round to a new figure, in ones a second. */
const ROUND_SPEED = 1.2
const JAW = 0.45
/** No move lasts longer, however it goes. */
const LONGEST = 12
/** He may join a figure at its start, or so far along. */
const ENTRIES = [0, 0.12, 0.24, 0.36] as const
/** How much he heeds the words on the page, and how much is chance. */
const HEEDS = 900
const CHANCE = 260

/** Who dances: his flight, and the smallest circle he can fly. */
export interface Dancer extends Motion {
  radius: number
}

/** Where he dances. All of it comes from the page. */
export interface Floor extends AreaClaims {
  view: WindowView
  emptySpace: EmptySpace
  /** His usual speed on this screen. */
  cruise: number
}

interface Way {
  along: number
  across: number
  isBack: boolean
}

/** A figure can be drawn from four sides, and from either end. */
const WAYS: readonly Way[] = [1, -1].flatMap((along) =>
  [1, -1].flatMap((across) =>
    [false, true].map((isBack) => ({ along, across, isBack }))
  )
)

/**
 * The dance of the dragon while nobody scrolls. A pearl draws one figure after
 * the other and he runs after it: two moves at full speed, a beat of stillness,
 * and off again. The moves are dealt like cards, so no two rounds are the same.
 */
export class Dance {
  private readonly dice: Dice
  private cards: Move[] = []
  /** The last words are near, and he goes all out. */
  private isFinale = false
  private move: Move | null = null
  private chase: Chase | null = null
  /** Seconds in this move. */
  private age = 0
  private danced = 0
  /** Seconds of the pose that are left. */
  private posing = 0

  constructor(dice: Dice) {
    this.dice = dice
  }

  /** What he dances right now. */
  get name(): string {
    return this.move?.name ?? ''
  }

  /** The reader does something else. The next dance begins with a new move. */
  stop() {
    this.chase = null
    this.posing = 0
    this.danced = 0
  }

  /** Where he flies in this tick, and how fast. */
  next(seconds: number, dancer: Dancer, floor: Floor): FlightCourse {
    this.turnTheCards(floor)
    const here = inWindow(dancer, floor.view)
    this.age += seconds
    this.posing -= seconds
    if (this.posing <= 0 && this.isDone) this.goOn(here, floor)
    const isPosing = this.posing > 0
    const { off, speed } =
      isPosing || !this.chase
        ? pose(here, floor)
        : this.chase.next(seconds, here)
    return {
      heading: dancer.heading,
      turnToMake: off,
      speed,
      jaw: isPosing ? POSE.jaw : JAW,
      steady: 1,
    }
  }

  private get isDone(): boolean {
    return !this.chase || this.chase.isOver || this.age > LONGEST
  }

  /** The move is over: a pose, or the next one. */
  private goOn(here: Dancer, floor: Floor) {
    if (this.danced >= MOVES_IN_A_ROW && hasRoom(here, floor)) {
      this.danced = 0
      this.posing = POSE.seconds
      return
    }
    this.danced += 1
    this.age = 0
    this.move = this.deal()
    this.chase = this.fallInto(this.move, here, floor)
  }

  /** He thinks the figure through from every side, and takes the best. */
  private fallInto(move: Move, here: Dancer, floor: Floor): Chase | null {
    const { view, emptySpace, cruise } = floor
    const ground = flyingAreaFor(floor, view)
    const one = halfWidth(ground, view)
    const speeds = {
      least: cruise * LEAST_SPEED,
      most: one * move.speed,
      round: Math.max(cruise, one * ROUND_SPEED),
    }
    let best: Chase | null = null
    let most = Number.NEGATIVE_INFINITY
    for (const way of WAYS) {
      const line = new PearlLine(laidOut(move, way, { ground, view }))
      const words = emptySpace.costAlong(onPage(line, view)) * HEEDS
      for (const share of ENTRIES) {
        const chase = new Chase(line, share * line.length, speeds)
        const promise =
          chase.promise(here, here.radius, (spot) => isInside(spot, view)) -
          words +
          this.dice() * CHANCE
        if (promise <= most) continue
        most = promise
        best = chase
      }
    }
    return best
  }

  /** At the last words he plays with other cards. */
  private turnTheCards(floor: Floor) {
    const isFinale = lastWordsInWindow(floor, floor.view) !== null
    if (isFinale === this.isFinale) return
    this.isFinale = isFinale
    this.cards = []
    this.stop()
  }

  private deal(): Move {
    if (this.cards.length === 0) {
      this.cards = [...(this.isFinale ? FINALE : SHOW)]
        .map((move) => ({ move, at: this.dice() }))
        .toSorted((a, b) => a.at - b.at)
        .map(({ move }) => move)
    }
    const next = this.cards.findIndex((move) => move !== this.move)
    const [move] = this.cards.splice(Math.max(0, next), 1)
    return move ?? (SHOW[0] as Move)
  }
}

/** Everything in the dance is measured from the top of the window. */
function inWindow(dancer: Dancer, view: WindowView): Dancer {
  const { x, y, heading, turnSpeed, speed, radius } = dancer
  return { x, y: y - view.top, heading, turnSpeed, speed, radius }
}

/** A few spots of a line, back on the page. */
const onPage = ({ spots }: PearlLine, view: WindowView): Point[] =>
  spots
    .filter((_, i) => i % 8 === 0)
    .map(({ x, y }) => ({ x, y: y + view.top }))

const isInside = ({ x, y }: Point, view: WindowView) =>
  x > 0 && x < view.width && y > 0 && y < view.height

/** Where he will be once he has slowed down for a pose. */
const slowedDown = ({ x, y, heading, speed }: Dancer): Point => ({
  x: x + Math.cos(heading) * speed * 0.35,
  y: y + Math.sin(heading) * speed * 0.35,
})

/** He poses inside the window, and never over the last words. */
function hasRoom(here: Dancer, floor: Floor): boolean {
  const { view } = floor
  const there = slowedDown(here)
  if (!(isInside(here, view) && isInside(there, view))) return false
  const words = lastWordsInWindow(floor, view)
  return !words || Math.abs(there.y / view.height - words.y) > OFF_WORDS
}

/** Slowly toward a free place, with his weight still in it. */
function pose(here: Dancer, floor: Floor) {
  const { view, cruise } = floor
  const words = lastWordsInWindow(floor, view)
  const side = words && slowedDown(here).y < words.y * view.height ? -1 : 1
  const ground = flyingAreaFor(floor, view)
  const down = words ? words.y + side * BESIDE_WORDS : ground.y
  const way = Math.atan2(
    view.height * down - here.y,
    view.width * ground.x - here.x
  )
  const off = turnBetween(here.heading, way)
  return steering(here, {
    turn: clamp(off * 2, -POSE.turn, POSE.turn),
    wanted: cruise * POSE.speed,
  })
}

/** Half of the shorter side of his ground, which the moves are measured in. */
const halfWidth = ({ wide, high }: FlyingArea, view: WindowView) =>
  Math.min(view.width * wide, view.height * high) / 2

/** A move on this ground, in pixels: turned upright where the ground is. */
function laidOut(
  move: Move,
  way: Way,
  { ground, view }: { ground: FlyingArea; view: WindowView }
): Point[] {
  const one = halfWidth(ground, view)
  const wide = (view.width * ground.wide) / 2
  const high = (view.height * ground.high) / 2
  const isTall = high > wide
  const place = ([along, across]: Spot): Point => {
    const a = along * way.along * one
    const b = across * way.across * one
    return {
      x: view.width * ground.x + (isTall ? b : a),
      y: view.height * ground.y + (isTall ? a : b),
    }
  }
  const spots = move.spots(Math.max(wide, high) / one).map(place)
  return way.isBack ? spots.toReversed() : spots
}

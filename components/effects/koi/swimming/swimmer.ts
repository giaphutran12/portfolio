import {
  AnimalBody,
  type Bearing,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import type { FoodPiece } from '@/components/effects/koi/shared/food'
import {
  chance,
  clamp,
  mix,
  type Point,
  rise,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import {
  type Dice,
  makeDice,
  Wander,
} from '@/components/effects/koi/shared/random'
import {
  shorterTurnOnto,
  wayPast,
} from '@/components/effects/koi/shared/turn-onto'
import type { Flow, River } from '@/components/effects/koi/water/river'
import { type Drive, SwimmingBody } from './swimming-body'

/** Head of a koi, in its own units. */
const KOI_HEAD = 1.05
const CORE = 0.36
const UP = -Math.PI / 2
const MOUTH = 15
/** The bend a koi swims easily, in its own lengths. */
const BEND = 0.25
/** Food that needs a longer turn it swims past first, in radians. */
const MOST_TURNING = 3.9

export interface Character {
  seed: number
  size: number
  /** 0 shy, 1 fearless. */
  bold: number
  /** 0 busy, 1 mostly coasting. */
  lazy: number
  /** Which way it likes to turn, -1 to 1. */
  leaning: number
  /** Its own beat, about 1. */
  tempo: number
  isLoner: boolean
  /** Below the page is negative. */
  depth: number
}

export interface Rush extends Point {
  /** Pointer speed in pixels a second. */
  speed: number
}

export interface Pool {
  river: River
  /** The part of the page on screen. */
  view: { width: number; height: number; top: number }
  /** How fast the screen travels down the page, smoothed. */
  scrollSpeed: number
  fish: readonly Swimmer[]
  foodPieces: readonly FoodPiece[]
  rush: Rush | null
  /** Something large overhead. */
  shadow: Point | null
}

/** An order that replaces the fish's own wishes for a moment. */
export interface SwimCourse {
  heading: number
  /** Speed through the water, pixels a second. */
  speed: number
  power?: number
  jaw?: number
  /** How hard it curls into the turn, 1 as when it is startled. */
  curls?: number
}

type Mood = 'beat' | 'glide'

export function characterOf(seed: number, index: number): Character {
  const dice = makeDice(seed * 97 + index * 13.7 + 1)
  return {
    seed: seed + index * 3.1,
    size: mix(0.56, 0.86, dice()),
    bold: dice(),
    lazy: dice(),
    leaning: dice() * 2 - 1,
    tempo: mix(0.85, 1.2, dice()),
    isLoner: index % 3 === 2,
    depth: -8 - 42 * dice(),
  }
}

/** One koi: a body that swims, and a mind that decides why. */
export class Swimmer {
  readonly character: Character
  readonly animalBody: AnimalBody
  readonly swimmingBody: SwimmingBody
  private dice: Dice
  private turning: Wander
  private drift: Wander
  private rise_: Wander
  private mood: Mood = 'beat'
  private moodLeft = 0.5
  private aim = -Math.PI / 2
  private goalHeading = -Math.PI / 2
  heading = -Math.PI / 2
  private turnSpeed = 0
  private bend = 0
  private rate = 0.8
  private power = 0.6
  private jaw = 0
  private startle = 0
  private startleSide = 1
  private calmLeft = 0
  /** Where it holds itself on screen, as shares of the screen. */
  station: Point
  noticed = 0
  private burst = 0
  private wish: SwimCourse = { heading: -Math.PI / 2, speed: 100 }
  order: SwimCourse | null = null
  /** Set for the frame in which it takes a crumb. */
  ate: FoodPiece | null = null
  /** Tired fish let go and are carried off. */
  isTired = false
  /** Seconds since the fall began to take it down with it. */
  swept = 0
  private hidden = 0

  constructor(
    character: Character,
    station: Point,
    grows?: ConstructorParameters<typeof AnimalBody>[2]
  ) {
    this.character = character
    this.station = station
    this.dice = makeDice(character.seed)
    this.turning = new Wander(this.dice, 0.75, 1.7)
    this.drift = new Wander(this.dice, 0.16, 5)
    this.rise_ = new Wander(this.dice, 0.12, 4)
    this.animalBody = new AnimalBody(character.seed, character.size, grows)
    this.swimmingBody = new SwimmingBody(
      20,
      { length: this.length, skull: this.skull, dragon: 0 },
      character.seed
    )
  }

  get length() {
    const { growth } = this.animalBody
    return (KOI_HEAD + growth.length) * this.animalBody.unit
  }

  get skull() {
    return KOI_HEAD / (KOI_HEAD + this.animalBody.growth.length)
  }

  get nose(): Point {
    return this.swimmingBody.at(0)
  }

  /** Where the skull points right now, wag and all. */
  get bearing(): number {
    const nose = this.swimmingBody.at(0)
    const neck = this.swimmingBody.at(this.skull * this.length)
    return Math.atan2(nose.y - neck.y, nose.x - neck.x)
  }

  get beatNow() {
    return { rate: this.rate, power: this.power }
  }

  get middle(): Point {
    return this.swimmingBody.at(this.length * 0.4)
  }

  /** Puts it down swimming. Only ever used where nobody can see it. */
  place(x: number, y: number, heading: number, speed: number, flow: Flow) {
    const { swimmingBody, animalBody, character } = this
    swimmingBody.reshape({ length: this.length, skull: this.skull, dragon: 0 })
    swimmingBody.place(x, y, heading, speed, {
      bend: 0,
      roll: 0,
      depth: character.depth,
    })
    for (const link of swimmingBody.links) {
      link.vx += flow.x
      link.vy += flow.y
    }
    this.heading = heading
    this.aim = heading
    this.goalHeading = heading
    this.bend = 0
    this.turnSpeed = 0
    this.rate = clamp(speed / (this.length * 0.85), 0.6, 4)
    this.power = 0.8
    swimmingBody.rhythm.settle(0.95, this.power)
    for (const [i, spot] of animalBody.spine.entries()) {
      const far = this.length * mix(this.skull, 1, i / (SPINE_POINTS - 1))
      Object.assign(spot, swimmingBody.at(far), {
        roll: 0,
        perspective: 1,
        faded: 0,
      })
    }
    animalBody.settle()
    this.hidden = 0
  }

  /** The water it swims in moved with the reader, and it moves along. */
  carry(dy: number) {
    this.swimmingBody.shift(0, dy)
    this.animalBody.shift(0, dy)
  }

  /**
   * Goes on swimming from the line it lies on right now, after something else
   * moved it. Nothing jumps: same places, same size.
   */
  takeOver(speed: number) {
    const { swimmingBody, animalBody } = this
    const { spine, head } = animalBody
    const [neck] = spine
    if (!neck) return
    animalBody.scale *= neck.perspective
    const { ahead, at } = head.frame
    const nose = KOI_HEAD * animalBody.unit
    const way = [
      { x: at[0] + ahead[0] * nose, y: at[1] + ahead[1] * nose },
      ...spine.map(({ x, y }) => ({ x, y })),
    ]
    swimmingBody.reshape({ length: this.length, skull: this.skull, dragon: 0 })
    swimmingBody.lay(way, speed)
    this.heading = Math.atan2(ahead[1], ahead[0])
    this.aim = this.heading
    this.goalHeading = this.heading
    this.bend = 0
    this.turnSpeed = 0
    this.power = 0.8
    this.hidden = 0
  }

  step(seconds: number, pool: Pool) {
    this.feel(seconds)
    this.wish = this.order ?? this.decide(seconds, pool)
    this.swim(seconds, this.wish, pool)
  }

  /** Where the front of the body points, without the wag of the beat. */
  private feel(seconds: number) {
    const { swimmingBody, length } = this
    const nose = swimmingBody.at(0)
    const core = swimmingBody.at(length * CORE)
    const now = Math.atan2(nose.y - core.y, nose.x - core.x)
    const step = turnBetween(this.heading, now) * Math.min(1, seconds * 11)
    this.heading += step
    const rate = step / seconds
    this.turnSpeed += (rate - this.turnSpeed) * Math.min(1, seconds * 14)
  }

  private decide(seconds: number, pool: Pool): SwimCourse {
    const { character } = this
    this.noticeRush(seconds, pool)
    if (this.startle > 0) return this.kick(seconds)

    const food = this.hunt(seconds, pool)
    if (food) return food
    this.jaw += (0 - this.jaw) * Math.min(1, seconds * 6)

    const flow = { x: 0, y: 0 }
    const { x, y } = this.middle
    pool.river.flowAt(x, y, flow)
    const pull = Math.hypot(flow.x, flow.y)
    const against = clamp(
      Math.max((pull - 19) / 14, Math.abs(pool.scrollSpeed) / 140)
    )
    const free = this.roam(seconds, pool)
    const held = this.hold(seconds, pool, flow)
    const vx = mix(
      Math.cos(free.heading) * free.speed,
      Math.cos(held.heading) * held.speed,
      against
    )
    const vy = mix(
      Math.sin(free.heading) * free.speed,
      Math.sin(held.heading) * held.speed,
      against
    )
    const near = this.company(pool)
    const speed = mix(free.speed, held.speed, against)
    const shy = 70 * (1.2 - character.bold * 0.5)
    const heading = Math.atan2(vy + near.y * shy, vx + near.x * shy)
    const away = Math.abs(turnBetween(this.heading, heading))
    return {
      heading,
      speed,
      curls: against * rise(0.6, 1.6, away),
      ...(held.power === undefined || against < 0.5
        ? { power: free.power ?? 1 }
        : { power: held.power }),
    }
  }

  /** Quiet water: curved, unhurried, a few beats and a long coast. */
  private roam(seconds: number, pool: Pool): SwimCourse {
    const { character, dice, length } = this
    this.moodLeft -= seconds
    if (this.moodLeft < 0) {
      this.mood = this.mood === 'beat' ? 'glide' : 'beat'
      this.moodLeft =
        this.mood === 'beat'
          ? mix(0.9, 2.6, dice()) * mix(1.2, 0.7, character.lazy)
          : mix(0.5, 1.9, dice() ** 1.3) * mix(0.6, 1.5, character.lazy)
      if (this.mood === 'beat') this.burst = mix(0.7, 1.35, dice())
    }
    const wander = this.turning.step(seconds) + character.leaning * 0.16
    this.aim += wander * seconds
    if (this.isTired) return this.leave(pool)
    const inward = this.inward(pool)
    const strong = Math.hypot(inward.x, inward.y)
    if (strong > 0.02) {
      const home = Math.atan2(inward.y, inward.x)
      const turn = turnBetween(this.aim, home)
      this.aim += turn * Math.min(1, seconds * 1.5 * Math.min(1.6, strong))
    }
    const lag = turnBetween(this.heading, this.aim)
    if (Math.abs(lag) > 1.3) this.aim = this.heading + Math.sign(lag) * 1.3
    const cruise = length * 0.62 * character.tempo * this.burst
    const hurry = Math.max(0, strong - 0.6) * length * 0.9
    return {
      heading: this.aim,
      speed: cruise + hurry,
      power: this.mood === 'beat' || hurry > 20 ? 1 : 0.05,
    }
  }

  /** It stays behind when the others go on, and slips out at the side. */
  private leave({ view }: Pool): SwimCourse {
    const isLeft = this.nose.x < view.width / 2
    const heading = isLeft ? Math.PI - 0.2 : 0.2
    this.aim += turnBetween(this.aim, heading) * 0.02
    return { heading: this.aim, speed: this.length * 0.8, power: 1 }
  }

  /** How badly it wants to come back into view, and which way that is. */
  private inward({ view, shadow }: Pool): Point {
    const { x, y } = this.nose
    const { velocity } = this.swimmingBody
    const { bold } = this.character
    const ahead = 0.9
    const px = x + velocity.x * ahead
    const py = y + velocity.y * ahead - view.top
    const edgeX = view.width * 0.06
    const top = view.height * mix(0.2, 0.14, bold)
    const low = view.height * 0.9
    let ix = 0
    let iy = 0
    if (px < edgeX) ix += (edgeX - px) / (view.width * 0.14)
    if (px > view.width - edgeX) {
      ix -= (px - view.width + edgeX) / (view.width * 0.14)
    }
    if (py < top) iy += (top - py) / (view.height * 0.16)
    if (py > low) iy -= (py - low) / (view.height * 0.16)
    for (const threat of [shadow && { ...shadow, size: 330 }]) {
      if (!threat) continue
      const dx = x - threat.x
      const dy = y - threat.y
      const far = Math.hypot(dx, dy) || 1
      if (far < threat.size) {
        const push = (1.8 * (threat.size - far)) / threat.size
        ix += (dx / far) * push
        iy += (dy / far) * push
      }
    }
    return { x: ix, y: iy }
  }

  /**
   * Strong water: face it, and swim just hard enough to keep a place on
   * screen. A fish that wants to be lower lets itself be carried, tail first.
   * It never turns round: it swims against the water all the way.
   */
  private hold(
    seconds: number,
    { view, scrollSpeed }: Pool,
    flow: Flow,
    goal: Point | null = null
  ): SwimCourse {
    const { station, length, character } = this
    const { x, y } = this.middle
    const sx = clamp(station.x + this.drift.step(seconds), 0.05, 0.95)
    const sy = clamp(station.y + this.rise_.step(seconds), 0.16, 0.88)
    const tired = this.isTired ? 420 : 0
    const toX = goal?.x ?? sx * view.width
    const toY = goal?.y ?? view.top + sy * view.height
    const wantX = clamp((toX - x) * 0.7, -190, 190)
    const wantY = clamp((toY - y) * 0.8, -230, 160) + tired
    const effort = Math.max(length * 0.14, flow.y - wantY)
    this.moodLeft -= seconds
    if (this.moodLeft < 0) {
      this.burst = mix(0.72, 1.34, this.dice())
      this.moodLeft = mix(0.5, 1.7, this.dice())
    }
    const hard = Math.abs(scrollSpeed) * 0.22
    const speed = Math.hypot(wantX * 0.7, effort) * this.burst + hard
    return {
      heading: Math.atan2(-Math.max(effort, length * 0.5), wantX * 0.7),
      speed,
      power: speed < length * 0.2 ? 0.12 : mix(0.9, 1.05, character.bold),
    }
  }

  /** Keeps apart, lines up, comes together. Loosely. */
  private company({ fish }: Pool): Point {
    const { character, length } = this
    const { x, y } = this.middle
    const sum = { x: 0, y: 0 }
    const care = character.isLoner ? 0.25 : 1
    for (const other of fish) {
      if (other === this) continue
      const spot = other.middle
      const dx = spot.x - x
      const dy = spot.y - y
      const far = Math.hypot(dx, dy) || 1
      const close = (length + other.length) * 0.36
      if (far < close) {
        const push = (2.4 * (close - far)) / close
        sum.x -= (dx / far) * push
        sum.y -= (dy / far) * push
      } else if (far < length * 1.7) {
        sum.x += Math.cos(other.heading) * 0.35 * care
        sum.y += Math.sin(other.heading) * 0.35 * care
      } else if (far < length * 4.5) {
        sum.x += (dx / far) * 0.16 * care
        sum.y += (dy / far) * 0.16 * care
      }
    }
    return sum
  }

  /** Sees food ahead sooner than behind, and swims to where it will be. */
  private hunt(seconds: number, pool: Pool): SwimCourse | null {
    const { foodPieces, river, view } = pool
    const { character, length } = this
    const nose = this.nose
    let best: FoodPiece | null = null
    let least = Number.POSITIVE_INFINITY
    for (const crumb of foodPieces) {
      if (crumb.isEaten) continue
      const dx = crumb.x - nose.x
      const dy = crumb.y - nose.y
      const far = Math.hypot(dx, dy)
      const off = Math.abs(turnBetween(this.heading, Math.atan2(dy, dx)))
      const shy = 1 - character.bold
      const wait = shy * (0.5 * chance(character.seed + crumb.seed) + off * 0.3)
      if (crumb.age < wait || crumb.y > view.top + view.height * 1.05) continue
      const cost = far * (1 + off * 0.35) * mix(0.8, 1.3, character.lazy)
      if (cost < least) {
        least = cost
        best = crumb
      }
    }
    if (!best) {
      this.noticed = 0
      return null
    }
    this.noticed += seconds
    const far = Math.hypot(best.x - nose.x, best.y - nose.y)
    const flow = { x: 0, y: 0 }
    river.flowAt(nose.x, nose.y, flow)
    const fast = length * mix(1.7, 3, character.bold)
    const time = Math.min(1.2, far / fast)
    const tx = best.x + (best.vx - flow.x) * time - nose.x
    const ty = best.y + (best.vy - flow.y) * time - nose.y
    const closing = rise(length * 0.62, length * 0.12, far)
    this.jaw += (closing - this.jaw) * Math.min(1, seconds * 14)
    if (far < MOUTH + length * 0.08) {
      best.isEaten = true
      this.ate = best
      this.aim = this.heading + (this.dice() < 0.5 ? -1 : 1) * 1.1
      this.mood = 'beat'
      this.moodLeft = 0.7
      this.burst = 2.4
    }
    const turn = shorterTurnOnto(
      { x: nose.x + tx, y: nose.y + ty },
      {
        ...nose,
        heading: this.heading,
        radiusPx: length * BEND,
        lean: -this.bend * length * BEND,
      }
    )
    const isPassing = Math.abs(turn) > MOST_TURNING
    const heading = isPassing
      ? wayPast({ ...nose, heading: this.heading }, view, length * BEND)
      : this.heading + clamp(turn, -2.6, 2.6)
    const isBehind = Math.abs(turnBetween(UP, heading)) > 1.5
    if (flow.y > 60 && isBehind) return this.hold(seconds, pool, flow, best)
    return {
      heading,
      speed:
        fast * mix(1, 0.42, closing) * mix(1, 0.5, clamp(Math.abs(turn) - 0.5)),
      power: closing > 0.6 ? 0.4 : 1.1,
      curls: isPassing ? 0 : rise(0.6, 1.6, Math.abs(turn)),
    }
  }

  private noticeRush(seconds: number, { rush }: Pool) {
    this.calmLeft -= seconds
    if (!rush || this.startle > 0 || this.calmLeft > 0) return
    const { x, y } = this.nose
    const dx = x - rush.x
    const dy = y - rush.y
    const reach = mix(230, 120, this.character.bold)
    if (rush.speed < 1100 || Math.hypot(dx, dy) > reach) return
    this.startle = 0.52
    this.calmLeft = 2.5
    const away = turnBetween(this.heading, Math.atan2(dy, dx))
    this.startleSide = Math.sign(away || this.character.leaning || 1)
  }

  /** Curl, kick, glide. */
  private kick(seconds: number): SwimCourse {
    this.startle -= seconds
    const isCurling = this.startle > 0.38
    if (this.startle <= 0) {
      this.aim = this.heading
      this.mood = 'glide'
      this.moodLeft = 1.1
    }
    return {
      heading: this.heading + this.startleSide * (isCurling ? 2.4 : 0.35),
      speed: this.length * (isCurling ? 1.6 : 3.4),
      power: 1.2,
      curls: isCurling ? 1 : 0,
    }
  }

  private swim(seconds: number, wish: SwimCourse, { river }: Pool) {
    const { length, swimmingBody, character } = this
    if (Math.abs(length - swimmingBody.build.length) > 0.4) {
      swimmingBody.reshape({ length, skull: this.skull, dragon: 0 })
    }
    const curls = wish.curls ?? 0
    const turn = turnBetween(this.goalHeading, wish.heading)
    const quick = this.startle > 0 ? 26 : mix(5.5, 14, curls)
    this.goalHeading += turn * Math.min(1, seconds * quick)
    const off = turnBetween(this.heading, this.goalHeading)
    const sharp = clamp((Math.abs(off) - 0.7) / 0.9)
    const tightest = mix(mix(2, 3.4, sharp), 3.6, curls) / length
    const wanted = clamp(
      (-off * 4.4 + this.turnSpeed * 0.42) / length,
      -tightest,
      tightest
    )
    const slew =
      (tightest / (this.startle > 0 ? 0.05 : mix(0.2, 0.13, sharp))) * seconds
    this.bend += clamp(wanted - this.bend, -slew, slew)

    const through =
      swimmingBody.through.x * Math.cos(this.heading) +
      swimmingBody.through.y * Math.sin(this.heading)
    const need = clamp((wish.speed - through) / length, -1.2, 1.6)
    const wave = length * 1.05
    const rate = clamp(
      (wish.speed / (wave * 0.82) + need * 0.85) * character.tempo ** 0.5,
      0.45,
      5.6
    )
    this.rate += (rate - this.rate) * Math.min(1, seconds * 5)
    const power =
      (wish.power ?? 1) *
      mix(0.72, 1, rise(0.5, 1.6, rate)) *
      mix(1, 0.62, rise(1.6, 4.4, rate))
    this.power += (power - this.power) * Math.min(1, seconds * 7)

    const drive: Drive = {
      beat: { rate: this.rate, power: this.power, waves: 0.95 },
      bend: this.bend,
      roll: clamp(-this.bend * length * 0.25, -0.4, 0.4),
      depth: character.depth,
      legs: 0,
      fins:
        clamp(off * 1.7 - this.turnSpeed * 0.4, -1, 1) *
        Math.max(length, 240) *
        mix(3, 5, curls),
      brake: clamp((through - wish.speed) / length - 0.35) * 0.5,
      flowAt: (x, y, flow) => river.flowAt(x, y, flow),
    }
    swimmingBody.step(seconds, drive)
  }

  /** Hands the swimming line to the figure, for the skin and the fins. */
  pose(seconds: number) {
    const { swimmingBody, animalBody, length, skull, wish } = this
    const { spine } = animalBody
    const from = skull * length
    for (const [i, spot] of spine.entries()) {
      const far = from + ((length - from) * i) / (SPINE_POINTS - 1)
      const { x, y } = swimmingBody.at(far)
      const mark = swimmingBody.trail.read(far)
      spot.x = x
      spot.y = y
      spot.roll = mark.roll
      spot.z = mark.depth
      spot.faded = 0
      spot.perspective = 1
    }
    const nose = swimmingBody.at(0)
    const neck = swimmingBody.at(from)
    const speed =
      Math.hypot(swimmingBody.through.x, swimmingBody.through.y) / length
    const bearing: Bearing = {
      heading: Math.atan2(nose.y - neck.y, nose.x - neck.x),
      lift: 0,
      jaw: Math.max(this.jaw, wish.jaw ?? 0) * 0.5,
      spread: clamp(1 - rise(0.5, 1.9, speed) - this.power * 0.25),
      steer: clamp(this.bend * length * 0.9, -1, 1),
      pace: 0,
      rush: clamp(speed / 2),
    }
    animalBody.follow(seconds, bearing)
  }

  /** Seconds since any of it was on screen. */
  outOfView(seconds: number, { view }: Pool): number {
    const { x, y } = this.middle
    const room = this.length * 0.75
    const isOut =
      x < -room ||
      x > view.width + room ||
      y < view.top - room ||
      y > view.top + view.height + room
    this.hidden = isOut ? this.hidden + seconds : 0
    return this.hidden
  }
}

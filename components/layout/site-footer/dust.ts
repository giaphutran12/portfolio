import { clamp, ease, mix, mixSquare, scatter, smoothstep } from './numbers'
import type { Shape } from './screen'
import { StepClock } from './step-clock'
import { type Dice, throwIn, Wind } from './wind'

/** The part of the picture the canvas covers, from its top, in heights. */
export const BOX = { top: 0.66, height: 0.28 } as const

/** The light, the hooves and the two horses, in shares of the width. */
const PLACES = {
  wide: {
    light: [0.355, 0.165],
    hooves: [0.29, 0.325, 0.36, 0.395],
    horses: [0.274, 0.41],
  },
  tall: {
    light: [0.5, 0.46],
    hooves: [0.33, 0.44, 0.57, 0.69],
    horses: [0.28, 0.725],
  },
} as const
/** The ground, from far away to right here, and how high the hooves stand. */
const FAR = 0.755
const NEAR = 0.935
const HOOVES = 0.845
/** The top of the riders. */
const RIDERS = 0.72
const LIT = 0.08
/** A picture shows a hop as long as it goes in so many seconds. */
const STROKE_SECONDS = 0.022
const THINNEST_STROKE = 0.00085

const MOST_GRAINS = 2600
const MOST_PUFFS = 240
/** Numbers for each piece: middle, axis, breadth, strength, seed, kind. */
export const NUMBERS = 8
const TRIES = 620
/** Below this the wind is too weak to lift a grain at all. */
const LEAST_WIND = 0.3
const GRAVITY = 0.175
const TICK_SECONDS = 1 / 60
/** It has been blowing for a while when one first looks. */
const TICKS_BEFORE = 90
const MOST_TICKS = 4

/** Lengths are heights of the picture. `deep` is 0 far away and 1 up front. */
interface Piece {
  x: number
  high: number
  deep: number
  vx: number
  up: number
}

interface Grain extends Piece {
  weight: number
}

interface Puff extends Piece {
  age: number
  lasts: number
  size: number
  thick: number
  seed: number
}

const cornerAt = (column: number, row: number) =>
  scatter(column * 127.1 + row * 311.7)

function noise(x: number, y: number): number {
  const left = Math.floor(x)
  const top = Math.floor(y)
  return mixSquare(
    cornerAt(left, top),
    cornerAt(left + 1, top),
    cornerAt(left, top + 1),
    cornerAt(left + 1, top + 1),
    ease(x - left),
    ease(y - top)
  )
}

/** Everything near is larger, and passes faster. */
const scaleOf = ({ deep }: { deep: number }) => mix(0.45, 1.7, deep)
const heightOf = ({ deep, high }: Piece) => mix(FAR, NEAR, deep ** 1.25) - high
const HOOF_DEEP = ((HOOVES - FAR) / (NEAR - FAR)) ** (1 / 1.25)

function carry(piece: Piece, windSpeed: number, grip: number) {
  piece.vx += (windSpeed - piece.vx) * TICK_SECONDS * grip
}

/** Moves every piece, the last one first. The last one takes the place of one that is gone. */
function moveAll<T>(pieces: T[], staysAfterMove: (piece: T) => boolean) {
  for (let i = pieces.length - 1; i >= 0; i--) {
    if (staysAfterMove(pieces[i] as T)) continue
    pieces[i] = pieces.at(-1) as T
    pieces.pop()
  }
}

/**
 * Dust as the wind really moves it. It comes in gusts, with quiet between them.
 * Sand moves only above a certain wind, and then with the third power of it: it
 * hops low over the ground, in ribbons that wander. The finest of it stays up,
 * curls behind whatever stands in the way, spreads and thins out. All lengths
 * are heights of the picture.
 */
export class Dust {
  readonly pieces = new Float32Array((MOST_GRAINS + MOST_PUFFS) * NUMBERS)
  /** So many of them are in the air now. */
  count = 0
  readonly wind: Wind
  private readonly place: (typeof PLACES)[Shape]
  private readonly grains: Grain[] = []
  private readonly puffs: Puff[] = []
  private readonly clock = new StepClock(TICK_SECONDS, MOST_TICKS)
  private time = 0

  constructor(
    readonly wide: number,
    private readonly dice: Dice
  ) {
    this.place = PLACES[wide > 1 ? 'wide' : 'tall']
    this.wind = new Wind(wide, dice)
    for (let i = 0; i < TICKS_BEFORE; i++) this.step()
  }

  move(seconds: number) {
    this.clock.pass(seconds, () => this.step())
    this.write()
  }

  private step() {
    this.time += TICK_SECONDS
    this.wind.blow(TICK_SECONDS)
    this.liftSand()
    this.liftDustAtHooves()
    moveAll(this.grains, (grain) => this.hop(grain))
    moveAll(this.puffs, (puff) => this.drift(puff))
  }

  private liftSand() {
    const { dice, wide } = this
    const tries = TRIES * (0.3 + 0.4 * wide)
    for (let i = 0; i < tries; i++) {
      this.tryToLift(dice() * (wide + 0.1) - 0.1, dice())
    }
  }

  private tryToLift(x: number, deep: number) {
    const wind = this.wind.at(x, deep)
    if (wind < LEAST_WIND) return
    const chance = (wind - LEAST_WIND) * wind * wind * 2.2
    const roll = this.dice()
    if (roll > chance) return
    if (roll < chance * 0.035) this.addPuff(x, deep, wind)
    if (this.grains.length < MOST_GRAINS && this.isInRibbon(x, deep)) {
      this.addGrain(x, deep, wind)
    }
  }

  private liftDustAtHooves() {
    const { dice } = this
    for (const hoof of this.place.hooves) {
      const x = hoof * this.wide
      const wind = this.wind.at(x, HOOF_DEEP)
      if (wind < LEAST_WIND || dice() > (wind - LEAST_WIND) * 0.3) continue
      const behind = x + dice() * 0.02
      this.addPuff(behind, HOOF_DEEP + throwIn(dice, [-0.03, 0.06]), wind)
    }
  }

  /** The ribbons: narrow, long, and never straight for long. */
  private isInRibbon(x: number, deep: number): boolean {
    const { time } = this
    const bend = noise(x * 2.3 - time * 0.55, 4.1) * 1.9
    const thread = noise(deep * 13 + bend, x * 0.9 - time * 0.42)
    return this.dice() <= 0.08 + smoothstep(0.5, 0.82, thread)
  }

  private addGrain(x: number, deep: number, wind: number) {
    const scale = scaleOf({ deep })
    this.grains.push({
      x,
      high: 0,
      deep,
      vx: wind * throwIn(this.dice, [0.25, 0.6]) * scale,
      up: this.hopSpeed(wind, scale),
      weight: throwIn(this.dice, [0.35, 1], 2),
    })
  }

  private addPuff(x: number, deep: number, wind: number) {
    if (this.puffs.length >= MOST_PUFFS) return
    const { dice } = this
    const scale = scaleOf({ deep })
    this.puffs.push({
      x,
      high: 0,
      deep,
      vx: wind * 0.12 * scale,
      up: throwIn(dice, [0.004, 0.034], 3) * scale,
      age: 0,
      lasts: throwIn(dice, [1.4, 4.2]),
      size: throwIn(dice, [0.012, 0.034], 2) * scale,
      thick: throwIn(dice, [0.25, 1], 1.6) * clamp(wind * 1.1),
      seed: dice(),
    })
  }

  /** Many low hops and a few high ones. */
  private hopSpeed(wind: number, scale: number): number {
    return -Math.log(1 - this.dice() * 0.98) * 0.028 * wind * scale
  }

  /** Up in a low arc and down again. In a strong wind it bounces on. */
  private hop(grain: Grain): boolean {
    const scale = scaleOf(grain)
    const wind = this.wind.at(grain.x, grain.deep)
    carry(grain, wind * 0.62 * scale, 2.4)
    grain.up -= GRAVITY * scale * TICK_SECONDS
    grain.x += grain.vx * TICK_SECONDS
    grain.high += grain.up * TICK_SECONDS
    if (grain.high > 0) return true
    grain.high = 0
    if (!this.canBounce(grain, wind)) return false
    grain.up = this.hopSpeed(wind, scale)
    grain.deep = clamp(grain.deep + (this.dice() - 0.5) * 0.012)
    return true
  }

  private canBounce({ x }: Grain, wind: number): boolean {
    return x < this.wide && wind > LEAST_WIND && this.dice() < 0.55 + wind * 0.3
  }

  /** Dust has no weight to speak of: it goes where the air goes, and thins. */
  private drift(puff: Puff): boolean {
    const scale = scaleOf(puff)
    const wind = this.wind.at(puff.x, puff.deep)
    const swirl = noise(puff.x * 7 + puff.seed * 40, this.time * 0.9) - 0.5
    carry(puff, (0.02 + wind * 0.34) * scale, 1.6)
    puff.age += TICK_SECONDS
    puff.x += (puff.vx + swirl * 0.03 * scale) * TICK_SECONDS
    puff.up *= 1 - TICK_SECONDS * 0.5
    const rise = (puff.up + swirl * 0.022 * scale) * TICK_SECONDS
    puff.high = Math.max(0, puff.high + rise)
    return puff.age < puff.lasts
  }

  /** Dust is seen where light falls on it. Outside it is hardly there. */
  private lightAt(x: number, y: number): number {
    const [middle, reach] = this.place.light
    const across = (x / this.wide - middle) / reach
    const down = (y - HOOVES) / LIT
    return 0.2 + 0.8 * Math.exp(-(across * across + down * down) * 0.8)
  }

  /** The horses stand before what blows past behind them. */
  private isHidden(grain: Grain): boolean {
    const [from, to] = this.place.horses
    const share = grain.x / this.wide
    const isBehind = grain.deep < HOOF_DEEP && share > from && share < to
    return isBehind && heightOf(grain) > RIDERS
  }

  private write() {
    this.count = 0
    for (const puff of this.puffs) this.writePiece(this.lookOfPuff(puff))
    for (const grain of this.grains) {
      if (!this.isHidden(grain)) this.writePiece(this.lookOfGrain(grain))
    }
  }

  private writePiece(look: readonly number[]) {
    this.pieces.set(look, this.count * NUMBERS)
    this.count++
  }

  private lookOfPuff(puff: Puff): number[] {
    const { x, size, age, lasts, thick, seed } = puff
    const share = age / lasts
    const wide = size * (1 + 2.3 * Math.sqrt(age))
    const y = heightOf(puff) - wide * 0.28
    const spread = (size / wide) ** 0.9
    const seen =
      smoothstep(0, 0.14, share) * (1 - share) ** 1.4 * thick * spread
    const lit = this.lightAt(x, y + wide * 0.4)
    return [x, y, wide * 2.3, 0, wide, seen * lit * 2, seed, 1]
  }

  private lookOfGrain(grain: Grain): number[] {
    const { x, vx, up, weight } = grain
    const y = heightOf(grain)
    const thin = THINNEST_STROKE * (0.6 + 0.4 * scaleOf(grain))
    const seen = weight * this.lightAt(x, y)
    const axis = [vx * STROKE_SECONDS + thin, -up * STROKE_SECONDS]
    return [x, y, ...axis, thin, seen, 0, 0]
  }
}

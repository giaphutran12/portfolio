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

const MOST_GRAINS = 2600
const MOST_PUFFS = 240
/** Numbers for each piece: middle, axis, breadth, strength, seed, kind. */
export const NUMBERS = 8
const TRIES = 620
/** Below this the wind is too weak to lift a grain at all. */
const LEAST = 0.3
const GRAVITY = 0.5
const TICK = 1 / 60
const MOST_TICKS = 4

interface Gust {
  /** Where its front is. Behind that it dies down over `long`. */
  front: number
  long: number
  speed: number
  force: number
  /** Which strip of the ground it runs over, 0 far to 1 near. */
  lane: number
  breadth: number
}

interface Grain {
  x: number
  high: number
  deep: number
  vx: number
  up: number
  weight: number
}

interface Puff {
  x: number
  high: number
  deep: number
  vx: number
  up: number
  age: number
  lasts: number
  size: number
  thick: number
  seed: number
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const mix = (a: number, b: number, share: number) => a + (b - a) * share
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const hash = (x: number, y: number) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return v - Math.floor(v)
}

function noise(x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = smooth(0, 1, x - i)
  const v = smooth(0, 1, y - j)
  return mix(
    mix(hash(i, j), hash(i + 1, j), u),
    mix(hash(i, j + 1), hash(i + 1, j + 1), u),
    v
  )
}

/** Everything near is larger, and passes faster. */
const scaleOf = (deep: number) => mix(0.45, 1.7, deep)
const groundOf = (deep: number) => mix(FAR, NEAR, deep ** 1.25)
const HOOF_DEEP = ((HOOVES - FAR) / (NEAR - FAR)) ** (1 / 1.25)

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
  private readonly wide: number
  private readonly place: (typeof PLACES)['wide' | 'tall']
  private readonly dice: () => number
  private readonly gusts: Gust[] = []
  private readonly grains: Grain[] = []
  private readonly puffs: Puff[] = []
  private time = 0
  private calm = 0
  private owed = 0

  constructor(wide: number, dice: () => number = Math.random) {
    this.wide = wide
    this.place = PLACES[wide > 1 ? 'wide' : 'tall']
    this.dice = dice
    this.rise()
    for (let i = 0; i < 90; i++) this.step()
  }

  move(seconds: number) {
    this.owed = Math.min(this.owed + seconds, TICK * MOST_TICKS)
    while (this.owed >= TICK) {
      this.owed -= TICK
      this.step()
    }
    this.write()
  }

  /** How hard it blows at a place, 0 to about 1. */
  windAt(x: number, deep: number): number {
    let most = 0
    for (const gust of this.gusts) {
      const behind = gust.front - x
      if (behind < 0) continue
      const along = smooth(0, 0.12, behind) * Math.exp(-behind / gust.long)
      const across = Math.exp(-(((deep - gust.lane) / gust.breadth) ** 2))
      most = Math.max(most, gust.force * along * across)
    }
    return most
  }

  private rise() {
    const { dice } = this
    const force = mix(0.55, 1.05, dice() ** 0.8)
    this.gusts.push({
      front: -0.1,
      long: mix(0.25, 0.9, dice()),
      speed: mix(0.34, 0.62, dice()) * (0.6 + 0.5 * force),
      force,
      lane: mix(0.25, 0.8, dice()),
      breadth: mix(0.16, 0.42, dice()),
    })
    /** Often two or three run close together, and then it is quiet. */
    this.calm = dice() < 0.5 ? mix(0.3, 1, dice()) : mix(1.6, 3.6, dice())
  }

  private step() {
    this.time += TICK
    this.calm -= TICK
    if (this.calm <= 0) this.rise()
    for (const gust of this.gusts) gust.front += gust.speed * TICK
    const [first] = this.gusts
    if (first && first.front > this.wide + first.long * 4) this.gusts.shift()
    this.lift()
    this.hop()
    this.drift()
  }

  /** The ribbons: narrow, long, and never straight for long. */
  private ribbonAt(x: number, deep: number): number {
    const { time } = this
    const bend = noise(x * 2.3 - time * 0.55, 4.1) * 1.9
    const thread = noise(deep * 13 + bend, x * 0.9 - time * 0.42)
    return smooth(0.5, 0.82, thread)
  }

  private lift() {
    const { dice, grains, puffs, wide } = this
    for (let i = 0; i < TRIES * (0.3 + 0.4 * wide); i++) {
      const x = dice() * (wide + 0.1) - 0.1
      const deep = dice()
      const wind = this.windAt(x, deep)
      if (wind < LEAST) continue
      const chance = (wind - LEAST) * wind * wind * 2.2
      const roll = dice()
      if (roll > chance) continue
      const scale = scaleOf(deep)
      if (roll < chance * 0.035 && puffs.length < MOST_PUFFS) {
        this.puff(x, deep, wind)
      }
      if (grains.length >= MOST_GRAINS) continue
      if (dice() > 0.08 + this.ribbonAt(x, deep)) continue
      grains.push({
        x,
        high: 0,
        deep,
        vx: wind * mix(0.25, 0.6, dice()) * scale,
        up: -Math.log(1 - dice() * 0.98) * 0.028 * wind * scale,
        weight: 0.35 + 0.65 * dice() ** 2,
      })
    }
    for (const hoof of this.place.hooves) {
      const x = hoof * wide
      const wind = this.windAt(x, HOOF_DEEP)
      if (wind < LEAST || dice() > (wind - LEAST) * 0.3) continue
      this.puff(x + dice() * 0.02, HOOF_DEEP + mix(-0.03, 0.06, dice()), wind)
    }
  }

  private puff(x: number, deep: number, wind: number) {
    if (this.puffs.length >= MOST_PUFFS) return
    const { dice } = this
    const scale = scaleOf(deep)
    this.puffs.push({
      x,
      high: 0,
      deep,
      vx: wind * 0.12 * scale,
      up: mix(0.004, 0.034, dice() ** 3) * scale,
      age: 0,
      lasts: mix(1.4, 4.2, dice()),
      size: mix(0.012, 0.034, dice() ** 2) * scale,
      thick: mix(0.25, 1, dice() ** 1.6) * clamp(wind * 1.1),
      seed: dice(),
    })
  }

  /** Up in a low arc and down again. In a strong wind it bounces on. */
  private hop() {
    const { grains, dice } = this
    for (let i = grains.length - 1; i >= 0; i--) {
      const grain = grains[i] as Grain
      const scale = scaleOf(grain.deep)
      const wind = this.windAt(grain.x, grain.deep)
      grain.vx += (wind * 0.62 * scale - grain.vx) * TICK * 2.4
      grain.up -= GRAVITY * scale * TICK * 0.35
      grain.x += grain.vx * TICK
      grain.high += grain.up * TICK
      if (grain.high > 0) continue
      grain.high = 0
      if (grain.x < this.wide && wind > LEAST && dice() < 0.55 + wind * 0.3) {
        grain.up = -Math.log(1 - dice() * 0.98) * 0.028 * wind * scale
        grain.deep = clamp(grain.deep + (dice() - 0.5) * 0.012)
        continue
      }
      grains[i] = grains.at(-1) as Grain
      grains.pop()
    }
  }

  /** Dust has no weight to speak of: it goes where the air goes, and thins. */
  private drift() {
    const { puffs, time } = this
    for (let i = puffs.length - 1; i >= 0; i--) {
      const puff = puffs[i] as Puff
      const scale = scaleOf(puff.deep)
      const wind = this.windAt(puff.x, puff.deep)
      const swirl = noise(puff.x * 7 + puff.seed * 40, time * 0.9) - 0.5
      puff.age += TICK
      puff.vx += ((0.02 + wind * 0.34) * scale - puff.vx) * TICK * 1.6
      puff.x += (puff.vx + swirl * 0.03 * scale) * TICK
      puff.up *= 1 - TICK * 0.5
      puff.high = Math.max(
        0,
        puff.high + (puff.up + swirl * 0.022 * scale) * TICK
      )
      if (puff.age < puff.lasts) continue
      puffs[i] = puffs.at(-1) as Puff
      puffs.pop()
    }
  }

  /** Dust is seen where light falls on it. Outside it is hardly there. */
  private lightAt(x: number, y: number): number {
    const [middle, reach] = this.place.light
    const across = (x / this.wide - middle) / reach
    const down = (y - HOOVES) / LIT
    return 0.2 + 0.8 * Math.exp(-(across * across + down * down) * 0.8)
  }

  /** The horses stand before what blows past behind them. */
  private isHidden(x: number, y: number, deep: number): boolean {
    const [from, to] = this.place.horses
    const share = x / this.wide
    return deep < HOOF_DEEP && share > from && share < to && y > RIDERS
  }

  private write() {
    const { pieces, grains, puffs } = this
    let i = 0
    const put = (numbers: readonly number[]) => {
      pieces.set(numbers, i)
      i += NUMBERS
    }
    for (const { x, high, deep, size, age, lasts, thick, seed } of puffs) {
      const share = age / lasts
      const wide = size * (1 + 2.3 * Math.sqrt(age))
      const y = groundOf(deep) - high - wide * 0.28
      const spread = (size / wide) ** 0.9
      const seen = smooth(0, 0.14, share) * (1 - share) ** 1.4 * thick * spread
      const lit = this.lightAt(x, y + wide * 0.4)
      put([x, y, wide * 2.3, 0, wide, seen * lit * 2, seed, 1])
    }
    for (const { x, high, deep, vx, up, weight } of grains) {
      const scale = scaleOf(deep)
      const y = groundOf(deep) - high
      if (this.isHidden(x, y, deep)) continue
      const long = 0.022
      const seen = weight * this.lightAt(x, y)
      const thin = 0.00085 * (0.6 + 0.4 * scale)
      put([x, y, vx * long + thin, -up * long, thin, seen, 0, 0])
    }
    this.count = i / NUMBERS
  }
}

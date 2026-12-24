import type { Lump } from '@/components/effects/koi/body/animal-body'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'

/** How wide the jaws go for something big. */
export const GAPE = 1.45
/** They slam in this time, and hold what they caught this far open. */
const SLAM = 0.08
const HOLD = 0.42
/** From closed jaws he first has to open them: for what is already in them. */
const OPENS = 0.14
/** More food waits: a short hop, chomp, chomp, and on to the next one. */
const HOP = { chomps: 1, each: 0.22, lasts: 0.5, high: 1.4 } as const
/**
 * The last one he eats like a crocodile. The jaws slam on it, he shakes it,
 * chomps on it, throws his head back and tosses it in, and they shut. The more
 * he had before it, the higher he leaps and the longer he chomps.
 */
const FEAST = { chomps: 2, more: 3, each: 0.2, high: 1.9, higher: 2.1 } as const
const SHAKE = { from: 0.1, to: 0.52, each: 0.3, far: 0.36 } as const
const TOSS = { lasts: 0.36, up: 0.5, far: 0.8 } as const
/** With every chomp the head jerks up. */
const JERK = 0.17
/** So many pieces in a row make the greatest feast. */
const GREAT = 5
/** Seconds without a catch, and the next one is the first again. */
const FORGETS = 3
/** It lies so far behind the tips of his teeth, in units of the head. */
const DEEP = 0.25
/** Fastest he leaps, in units of the body a second. */
const FASTEST_LEAP = 9
/** Radians a second, and shares of wide open a second. */
const FASTEST_THROW = 7.8
const CALMEST_THROW = 3.4
const FASTEST_JAW = 18
/** Two bites follow, and then a lump runs down the throat. */
const CHEWS = { after: 0.16, each: 0.25, wide: 0.42 } as const
const GULP = { after: 0.34, lasts: 1.1, start: 0.02, end: 0.26 } as const

/** 0 at both ends, 1 in the middle, and soft all the way. */
const swell = (time: number, from: number, to: number) =>
  Math.sin(clamp((time - from) / (to - from)) * Math.PI) ** 2

/** One piece between his jaws, from the first slam until it is gone. */
class Mouthful {
  /** Seconds since the jaws came to it. Before 0 they still open. */
  age: number
  readonly isLast: boolean
  /** When the jaws slam. With the last slam it is gone. */
  readonly slams: number[]
  readonly gone: number
  readonly high: number
  /** How great a feast it is, 0 to 1. */
  readonly great: number
  private readonly begins: number

  constructor(isLast: boolean, great: number, begins: number) {
    this.begins = begins
    this.age = begins
    this.isLast = isLast
    this.great = isLast ? great : 0
    this.high = isLast ? FEAST.high + FEAST.higher * great : HOP.high
    const { chomps, each } = isLast
      ? {
          chomps: FEAST.chomps + Math.round(FEAST.more * great),
          each: FEAST.each,
        }
      : HOP
    const first = isLast ? SHAKE.to + each : SLAM + each
    this.slams = [SLAM]
    for (let i = 0; i < chomps; i++) this.slams.push(first + i * each)
    if (isLast) this.slams.push(first + (chomps - 1) * each + TOSS.lasts)
    this.gone = this.slams.at(-1) ?? SLAM
  }

  get lasts(): number {
    return this.isLast ? this.gone : HOP.lasts
  }

  get isOver(): boolean {
    const chewed = this.gone + CHEWS.after + CHEWS.each * 2
    return this.age > (this.isLast ? chewed : HOP.lasts + this.begins)
  }

  get isGone(): boolean {
    return this.age >= this.gone
  }

  /** 0 on his way, 1 at the top of the leap. */
  get leap(): number {
    return swell(this.age, this.begins, this.lasts + this.begins)
  }

  get toss(): number {
    return this.isLast
      ? swell(this.age, this.gone - TOSS.lasts, this.gone + 0.02)
      : 0
  }

  get yaw(): number {
    if (!this.isLast) return 0
    const turn = ((this.age - SHAKE.from) / SHAKE.each) * Math.PI * 2
    return Math.sin(turn) * swell(this.age, SHAKE.from, SHAKE.to) * SHAKE.far
  }

  get nod(): number {
    let jerk = 0
    for (const slam of this.slams) {
      const from = Math.max(this.begins, slam - 0.16)
      jerk = Math.max(jerk, swell(this.age, from, from + 0.26))
    }
    const from = this.gone - TOSS.lasts - 0.1
    const back = this.isLast ? swell(this.age, from, this.gone + 0.36) : 0
    return Math.max(jerk * JERK, back * TOSS.up)
  }

  get jaw(): number {
    const { age, slams, gone } = this
    if (age < 0) return GAPE * rise(this.begins, 0, age)
    if (age >= gone) return this.isLast ? this.chewing : 0
    const next = slams.findIndex((slam) => age < slam)
    const slam = slams[next] ?? gone
    const shut = slam === gone ? 0 : HOLD
    if (next === 0) return mix(shut, GAPE, rise(slam, 0, age))
    const opens = slam - (this.isLast && slam === gone ? TOSS.lasts : HOP.each)
    const wide = Math.min(
      mix(HOLD, GAPE, rise(opens, opens + 0.09, age)),
      mix(shut, GAPE, rise(slam, slam - SLAM, age))
    )
    return age < opens ? HOLD : wide
  }

  private get chewing(): number {
    const bite = (this.age - this.gone - CHEWS.after) / CHEWS.each
    if (bite < 0 || bite > 2) return 0
    const wide = CHEWS.wide * (bite < 1 ? 1 : 0.6)
    return wide * Math.sin((bite % 1) * Math.PI) ** 2
  }
}

/** His meals in the air: what they do to his jaws, his neck and his way. */
export class Chewing {
  private now: Mouthful | null = null
  /** Pieces that are between his jaws and wait for their own chomp. */
  private waiting = 0
  /** Pieces in a row, and seconds since the last catch. */
  private row = 0
  private calm = FORGETS
  /** Seconds since something went down his throat. */
  private swallowed: number | null = null
  /** More food floats about that he will go for. */
  isMore = false
  /** Slams of the jaws, and pieces that are gone, ever since. */
  slams = 0
  eaten = 0
  /** How far the leap has carried him from his way, in pixels. */
  private leapt = 0
  /** How fast the neck shall reach to the right of its way, and how fast it does. */
  strike = 0
  private reaching = 0
  /** How the head is thrown about, on top of where it looks. */
  readonly thrown = { yaw: 0, nod: 0 }

  forget() {
    this.now = null
    this.waiting = 0
    this.row = 0
    this.swallowed = null
    this.leapt = 0
    this.reaching = 0
    this.thrown.yaw = 0
    this.thrown.nod = 0
  }

  /** Something is between his jaws that is not gone yet. */
  get isFull(): boolean {
    return this.waiting > 0 || (this.now !== null && !this.now.isGone)
  }

  /** How great the feast is that he is at, 0 to 1. */
  get great(): number {
    return this.now?.great ?? 0
  }

  /** So many pieces are between his jaws. Every one gets its own chomp. */
  start(pieces: number) {
    if (this.calm >= FORGETS) this.row = 0
    this.calm = 0
    this.waiting += pieces
    if (!this.now || this.now.isGone) this.next(0)
  }

  private next(begins: number) {
    this.waiting -= 1
    this.row += 1
    const isLast = this.waiting === 0 && !this.isMore
    const great = clamp((this.row - 1) / (GREAT - 1))
    this.now = new Mouthful(isLast, great, begins)
  }

  /** Pixels the neck reaches to the right for the food, just before the bite. */
  reach(seconds: number): number {
    this.reaching += (this.strike - this.reaching) * Math.min(1, seconds * 12)
    this.strike = 0
    return this.reaching * seconds
  }

  /** Pixels he leaps to the right with what he caught. `high` is one unit. */
  leap(seconds: number, high: number): number {
    const { now, leapt } = this
    const wanted = now ? now.leap * now.high * high : 0
    /** Another catch on the way up must not throw him back at once. */
    const most = FASTEST_LEAP * Math.abs(high) * seconds
    const by = clamp(wanted - leapt, -most, most)
    this.leapt += by
    return by
  }

  /** The head goes from side to side, jerks with every chomp, then far back. */
  throwHead(seconds: number) {
    const { thrown, now } = this
    const most = (this.isFull ? FASTEST_THROW : CALMEST_THROW) * seconds
    thrown.yaw += clamp((now?.yaw ?? 0) - thrown.yaw, -most, most)
    thrown.nod += clamp((now?.nod ?? 0) - thrown.nod, -most, most)
  }

  /** How far before his teeth the food lies, in units of the head. */
  get ahead(): number {
    return (this.now?.toss ?? 0) * TOSS.far - DEEP
  }

  /** The jaws after this tick and the lump in the throat, or null: no meal. */
  chew(
    seconds: number,
    { jaw, hungry }: { jaw: number; hungry: number }
  ): { jaw: number; lump: Lump | null } | null {
    /** While more of it floats about, the row goes on. */
    if (!this.isMore) this.calm += seconds
    const { now, swallowed } = this
    const lump = this.swallow(seconds)
    if (!now) return swallowed === null ? null : { jaw, lump }
    const was = now.age
    now.age += seconds
    for (const slam of now.slams) {
      if (was < slam && now.age >= slam) this.slams += 1
    }
    if (was < now.gone && now.isGone) {
      this.eaten += 1
      if (now.isLast || this.swallowed === null) this.swallowed = 0
    }
    if (now.isOver) {
      this.now = null
      if (this.waiting > 0) this.next(-OPENS)
    }
    /** The next one is near: he leaves the chewing and opens wide again. */
    if (now.isGone && this.waiting === 0 && hungry >= 0.1) return { jaw, lump }
    const most = FASTEST_JAW * seconds
    return { jaw: jaw + clamp(now.jaw - jaw, -most, most), lump }
  }

  private swallow(seconds: number): Lump | null {
    if (this.swallowed === null) return null
    this.swallowed += seconds
    const down = (this.swallowed - GULP.after) / GULP.lasts
    if (down >= 1) this.swallowed = null
    if (down <= 0 || down >= 1) return null
    return {
      at: mix(GULP.start, GULP.end, down),
      big: Math.min(1, down * 6, (1 - down) * 3),
    }
  }
}

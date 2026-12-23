import type { Lump } from './figure'
import { clamp, mix, rise } from './numbers'

/** How wide the jaws go for something big. */
export const GAPE = 1.45
/**
 * He eats like a crocodile. The jaws slam on it and hold it, he shakes it, he
 * throws his head back and tosses it in, and they shut. Seconds from the catch.
 */
const GRIP = { shut: 0.08, wide: 0.42 } as const
const SHAKE = { from: 0.1, to: 0.62, each: 0.3, far: 0.36 } as const
const TOSS = { from: 0.62, to: 0.94, up: 0.5, far: 0.8 } as const
/** It lies so far behind the tips of his teeth, in units of the head. */
const DEEP = 0.25
/** From here on the jaws are shut and it is gone. */
export const JAWS_CLOSE = 0.96
/** With the catch he leaps, so many units of his body high. */
const LEAP = { lasts: 0.85, high: 1.7 } as const
const FASTEST_LEAP = 8
/** Radians a second, and shares of wide open a second. */
const FASTEST_THROW = 7.8
const FASTEST_JAW = 16
/** Two bites follow, and then a lump runs down the throat. */
const CHEWS = { from: 1.12, each: 0.25, wide: 0.42 } as const
const GULP = { from: 1.3, lasts: 1.1, start: 0.02, end: 0.26 } as const
const MEAL = GULP.from + GULP.lasts

/** 0 at both ends, 1 in the middle, and soft all the way. */
const swell = (time: number, from: number, to: number) =>
  Math.sin(clamp((time - from) / (to - from)) * Math.PI) ** 2

/** How wide the jaws stand so long after the catch. */
function chewing(time: number): number {
  if (time < TOSS.from) return mix(GRIP.wide, GAPE, rise(GRIP.shut, 0, time))
  if (time < JAWS_CLOSE) {
    const open = rise(TOSS.from, TOSS.from + 0.12, time)
    const shut = rise(JAWS_CLOSE - 0.02, JAWS_CLOSE - 0.1, time)
    return Math.min(mix(GRIP.wide, GAPE, open), GAPE * shut)
  }
  const bite = (time - CHEWS.from) / CHEWS.each
  if (bite < 0 || bite > 2) return 0
  return CHEWS.wide * Math.sin((bite % 1) * Math.PI) ** 2 * (bite < 1 ? 1 : 0.6)
}

/** One meal in the air: what it does to his jaws, his neck and his way. */
export class Bite {
  /** Seconds since he caught something, or null. */
  private age: number | null = null
  /** How far the leap has carried him from his way, in pixels. */
  private leapt = 0
  /** 0 when more food waits: then he keeps to his way. */
  private leaps = 1
  /** How fast the neck shall reach to the right of its way, and how fast it does. */
  strike = 0
  private reaching = 0
  /** How the head is thrown about, on top of where it looks. */
  readonly thrown = { yaw: 0, nod: 0 }

  forget() {
    this.age = null
    this.leapt = 0
    this.reaching = 0
    this.thrown.yaw = 0
    this.thrown.nod = 0
  }

  /** He has something between his jaws. They shut, chew and swallow. */
  start(isMore = false) {
    this.age = 0
    this.leaps = isMore ? 0 : 1
  }

  /** Pixels the neck reaches to the right for the food, just before the bite. */
  reach(seconds: number): number {
    this.reaching += (this.strike - this.reaching) * Math.min(1, seconds * 12)
    this.strike = 0
    return this.reaching * seconds
  }

  /** Pixels he leaps to the right with what he caught. `high` is one unit. */
  leap(seconds: number, high: number): number {
    const { age, leapt } = this
    const wanted =
      age === null
        ? 0
        : swell(age, 0, LEAP.lasts) * LEAP.high * high * this.leaps
    /** Another catch on the way up must not throw him back at once. */
    const most = FASTEST_LEAP * Math.abs(high) * seconds
    const by = clamp(wanted - leapt, -most, most)
    this.leapt += by
    return by
  }

  /** The head goes from side to side, then far back. */
  throwHead(seconds: number) {
    const { thrown } = this
    const { yaw, nod } = this.throwing
    const most = FASTEST_THROW * seconds
    thrown.yaw += clamp(yaw - thrown.yaw, -most, most)
    thrown.nod += clamp(nod - thrown.nod, -most, most)
  }

  private get throwing(): { yaw: number; nod: number } {
    const { age } = this
    if (age === null) return { yaw: 0, nod: 0 }
    const wild = swell(age, SHAKE.from, SHAKE.to)
    const turn = ((age - SHAKE.from) / SHAKE.each) * Math.PI * 2
    return {
      yaw: Math.sin(turn) * wild * SHAKE.far,
      nod: swell(age, TOSS.from - 0.12, TOSS.to + 0.36) * TOSS.up,
    }
  }

  /** How far before his teeth the food lies, in units of the head. */
  get ahead(): number {
    return swell(this.age ?? 0, TOSS.from, TOSS.to) * TOSS.far - DEEP
  }

  /** The jaws after this tick and the lump in the throat, or null: no meal. */
  chew(
    seconds: number,
    { jaw, hungry }: { jaw: number; hungry: number }
  ): { jaw: number; lump: Lump | null } | null {
    if (this.age === null) return null
    this.age += seconds
    const { age } = this
    if (age > MEAL) this.age = null
    const down = (age - GULP.from) / GULP.lasts
    const isDown = down > 0 && down < 1
    const lump = isDown
      ? {
          at: mix(GULP.start, GULP.end, down),
          big: Math.min(1, down * 6, (1 - down) * 3),
        }
      : null
    /** The next one is near: he leaves the chewing and opens wide again. */
    if (age >= JAWS_CLOSE && hungry >= 0.1) return { jaw, lump }
    const most = FASTEST_JAW * seconds
    return { jaw: jaw + clamp(chewing(age) - jaw, -most, most), lump }
  }
}

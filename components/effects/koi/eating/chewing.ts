import type { Lump } from '@/components/effects/koi/body/animal-body'
import { easeToward } from '@/components/effects/koi/shared/easing'
import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'

export const GAPE = 1.7
const SLAM = 0.08
const HOLD = 0.42
const OPENS = 0.14
const HOP = { chomps: 2, each: 0.2, lasts: 0.62, high: 2.6 } as const
const FEAST = { chomps: 2, more: 5, each: 0.22, high: 2.6, higher: 2 } as const
const SHAKE = { from: 0.1, to: 0.52, each: 0.3, far: 0.36 } as const
const TOSS = { lasts: 0.4, far: 0.8 } as const
const THROWS_BACK = 0.6
const GREAT = 5
const FORGETS = 3
const DEEP = 0.25
const FOLLOWS = 40
const CHEWS = { after: 0.16, each: 0.25, wide: 0.42 } as const
const GULP = { after: 0.34, lasts: 1.1, start: 0.02, end: 0.26 } as const

const swell = (time: number, from: number, to: number) =>
  Math.sin(clamp((time - from) / (to - from)) * Math.PI) ** 2

function slamsOf(isLast: boolean, great: number): number[] {
  const { chomps, each } = isLast
    ? {
        chomps: FEAST.chomps + Math.round(FEAST.more * great),
        each: FEAST.each,
      }
    : HOP
  const first = isLast ? SHAKE.to + each : SLAM + each
  const slams = [SLAM]
  for (let i = 0; i < chomps; i++) slams.push(first + i * each)
  if (isLast) slams.push(first + (chomps - 1) * each + TOSS.lasts)
  return slams
}

class Mouthful {
  age: number
  readonly isLast: boolean
  readonly slams: number[]
  readonly gone: number
  readonly high: number
  readonly great: number
  private readonly begins: number

  constructor(isLast: boolean, great: number, begins: number) {
    this.begins = begins
    this.age = begins
    this.isLast = isLast
    this.great = isLast ? great : 0
    this.high = isLast ? FEAST.high + FEAST.higher * great : HOP.high
    this.slams = slamsOf(isLast, great)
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
    return Math.max(this.leap, this.toss) * THROWS_BACK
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
    if (age < opens) return HOLD
    return Math.min(
      mix(HOLD, GAPE, rise(opens, opens + 0.09, age)),
      mix(shut, GAPE, rise(slam, slam - SLAM, age))
    )
  }

  private get chewing(): number {
    const bite = (this.age - this.gone - CHEWS.after) / CHEWS.each
    if (bite < 0 || bite > 2) return 0
    const wide = CHEWS.wide * (bite < 1 ? 1 : 0.6)
    return wide * Math.sin((bite % 1) * Math.PI) ** 2
  }
}

export class Chewing {
  private now: Mouthful | null = null
  private waiting = 0
  private row = 0
  private calm = FORGETS
  private swallowed: number | null = null
  isMore = false
  slams = 0
  eaten = 0
  leapPx = 0
  strike = 0
  private reaching = 0
  readonly thrown = { yaw: 0, nod: 0 }

  forget() {
    this.now = null
    this.waiting = 0
    this.row = 0
    this.swallowed = null
    this.leapPx = 0
    this.reaching = 0
    this.thrown.yaw = 0
    this.thrown.nod = 0
  }

  get isFull(): boolean {
    return this.waiting > 0 || (this.now !== null && !this.now.isGone)
  }

  get great(): number {
    return this.now?.great ?? 0
  }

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

  reach(seconds: number): number {
    this.reaching = easeToward(this.reaching, this.strike, 12, seconds)
    this.strike = 0
    return this.reaching * seconds
  }

  leap(seconds: number, high: number): number {
    const { now, leapPx } = this
    const wanted = now ? now.leap * now.high * high : 0
    this.leapPx = easeToward(leapPx, wanted, FOLLOWS, seconds)
    return this.leapPx - leapPx
  }

  throwHead(seconds: number) {
    const { thrown, now } = this
    thrown.yaw = easeToward(thrown.yaw, now?.yaw ?? 0, FOLLOWS, seconds)
    thrown.nod = easeToward(thrown.nod, now?.nod ?? 0, FOLLOWS, seconds)
  }

  get ahead(): number {
    return (this.now?.toss ?? 0) * TOSS.far - DEEP
  }

  chew(
    seconds: number,
    { jaw, hungry }: { jaw: number; hungry: number }
  ): { jaw: number; lump: Lump | null } | null {
    if (!this.isMore) this.calm += seconds
    const { now, swallowed } = this
    const lump = this.swallow(seconds)
    if (!now) return swallowed === null ? null : { jaw, lump }
    this.bite(now, seconds)
    const isReadyForMore = now.isGone && this.waiting === 0 && hungry >= 0.1
    if (isReadyForMore) return { jaw, lump }
    return { jaw: easeToward(jaw, now.jaw, FOLLOWS, seconds), lump }
  }

  private bite(now: Mouthful, seconds: number) {
    const was = now.age
    now.age += seconds
    for (const slam of now.slams) {
      if (was < slam && now.age >= slam) this.slams += 1
    }
    if (was < now.gone && now.isGone) {
      this.eaten += 1
      if (now.isLast || this.swallowed === null) this.swallowed = 0
    }
    if (!now.isOver) return
    this.now = null
    if (this.waiting > 0) this.next(-OPENS)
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

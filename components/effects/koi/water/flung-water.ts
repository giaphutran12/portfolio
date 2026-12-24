import { type Dice, makeDice } from '@/components/effects/koi/shared/random'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { agedBy } from './ageing'
import type { CopyRow } from './passes'

const DROPS = { most: 300, weight: 900 } as const
const STREAKS = { most: 26, seconds: 0.42 } as const

type SplashPlan = Parameters<WaterEffects['splash']>[2]

interface Drop {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  size: number
}

interface Streak {
  x: number
  y: number
  way: number
  reach: number
  age: number
}

/** Drops in the air and strokes of wind, as plain numbers. */
export class FlungWater {
  private readonly dice: Dice = makeDice(5)
  private drops: Drop[] = []
  private streaks: Streak[] = []

  /** Water thrown up from a spot, as flung ink. */
  splash(x: number, y: number, plan: SplashPlan, detail: number) {
    const count = Math.floor(plan.count * detail + this.dice())
    for (let i = 0; i < count; i++) {
      if (this.drops.length >= DROPS.most) this.drops.shift()
      this.drops.push(this.flingDrop(x, y, plan))
    }
  }

  private flingDrop(
    x: number,
    y: number,
    { force, wide = Math.PI, up = -Math.PI / 2, size = 1 }: SplashPlan
  ): Drop {
    const { dice } = this
    const way = up + (dice() - 0.5) * wide
    const speed = force * (0.25 + 0.95 * dice() ** 1.4)
    return {
      x: x + (dice() - 0.5) * 14,
      y: y + (dice() - 0.5) * 8,
      vx: Math.cos(way) * speed,
      vy: Math.sin(way) * speed,
      age: 0,
      life: 0.45 + 0.8 * dice(),
      size: (0.8 + 4.2 * dice() ** 3) * size,
    }
  }

  /** Wind: one thin dry stroke that is gone in a moment. */
  streak(x: number, y: number, way: number, reach: number) {
    if (this.streaks.length >= STREAKS.most) return
    this.streaks.push({ x, y, way, reach, age: 0 })
  }

  step(seconds: number) {
    for (const drop of this.drops) {
      drop.vy += DROPS.weight * seconds
      drop.x += drop.vx * seconds
      drop.y += drop.vy * seconds
    }
    this.drops = agedBy(this.drops, seconds, ({ life }) => life)
    this.streaks = agedBy(this.streaks, seconds, () => STREAKS.seconds)
  }

  /** What there is to draw, one row for each: first the drops, then the wind. */
  get marks(): readonly (readonly CopyRow[])[] {
    return [this.drops.map(markDrop), this.streaks.map(markStreak)]
  }
}

function markDrop({ x, y, vx, vy, age, life, size }: Drop): CopyRow {
  const long = size * (1.2 + Math.hypot(vx, vy) / 170)
  const left = 1 - age / life
  return [
    ...[x, y, Math.atan2(vy, vx), long],
    ...[size * (0.55 + 0.45 * left), 100 + size, Math.min(1, left * 2.4), 0],
  ]
}

function markStreak({ x, y, way, reach, age }: Streak): CopyRow {
  const share = age / STREAKS.seconds
  const run = reach * share
  return [
    ...[x - Math.cos(way) * run, y - Math.sin(way) * run, way + Math.PI],
    ...[reach * (0.5 + 0.5 * share), 1.5, 100 + (x % 1)],
    ...[Math.sin(share * Math.PI) * 0.7, 0],
  ]
}

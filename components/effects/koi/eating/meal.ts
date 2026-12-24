import { TICK } from '@/components/effects/koi/shared/clock'
import type { DrawnFood, FoodPiece } from '@/components/effects/koi/shared/food'
import {
  clamp,
  mix,
  type Point,
  rise,
} from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import type { WindowView } from '@/components/effects/koi/shared/window-view'
import type { Swimmer } from '@/components/effects/koi/swimming/swimmer'
import type { River } from '@/components/effects/koi/water/river'
import { Appetite } from './appetite'
import type { Chewing } from './chewing'

const MOST_CRUMBS = 9
/** Between his jaws a pearl is this small, so that they are seen to chomp. */
const CAUGHT = 0.62
/** Every slam leaves so much of it, and never less than the least. */
const BITTEN = 0.74
const LEAST_LEFT = 0.4
/** Pieces that wait in his mouth lie so far from the first one, in pixels. */
const TUCKED = 7

/** All the food there is: what floats about, and what is between his jaws. */
export class Meal {
  foodPieces: FoodPiece[] = []
  bites = 0
  /** Of the one animal. The small koi eat and stay small. */
  readonly appetite = new Appetite()
  /** What lies between his jaws. Every last slam takes one of them. */
  mouthfuls: (FoodPiece & { left: number })[] = []
  private slams = 0
  private eaten = 0
  private readonly waterEffects: WaterEffects
  private readonly dice: Dice

  constructor(stage: WaterEffects, dice: Dice) {
    this.waterEffects = stage
    this.dice = dice
  }

  drop({ x, y }: Point, kind: FoodPiece['kind']) {
    this.foodPieces = this.foodPieces.filter(({ isEaten }) => !isEaten)
    if (this.foodPieces.length >= MOST_CRUMBS) this.foodPieces.shift()
    this.foodPieces.push({
      x,
      y,
      vx: (this.dice() - 0.5) * 12,
      vy: 0,
      age: 0,
      isEaten: false,
      seed: this.dice(),
      kind,
    })
    this.waterEffects.splash(x, y, { count: 5, force: 130, wide: 3 })
    this.waterEffects.ring(x, y, 1)
  }

  /** It sinks slowly. In the water the river takes it along as well. */
  drift(
    view: WindowView,
    {
      river,
      isFlying,
      carried,
    }: { river: River; isFlying: boolean; carried: number }
  ) {
    const flow = { x: 0, y: 0 }
    const slow = isFlying ? 0 : 0.5
    for (const crumb of this.foodPieces) {
      crumb.age += TICK
      river.flowAt(crumb.x, crumb.y, flow)
      crumb.vx += (flow.x * slow - crumb.vx) * TICK * 1.6
      crumb.vy += (26 + flow.y * slow - crumb.vy) * TICK * 1.6
      crumb.x += crumb.vx * TICK
      crumb.y += crumb.vy * TICK + carried
    }
    const low = view.top + view.height * 1.15
    this.foodPieces = this.foodPieces.filter(
      ({ isEaten, y, age }) => !isEaten && y < low && age < 20
    )
  }

  /** A fish has eaten a grain. */
  taken(fish: Swimmer, { x, y }: Point) {
    this.bites += 1
    fish.ate = null
    this.waterEffects.splash(x, y, { count: 9, force: 210, wide: 6 })
    this.waterEffects.ring(x, y, 1.6)
  }

  /** The one animal has eaten a grain, as a koi. */
  fed(leader: Swimmer, crumb: Point) {
    this.appetite.take(1)
    this.taken(leader, crumb)
  }

  /** How many pieces his jaws have caught there. */
  eatAt({ x, y }: Point, reach: number): number {
    let caught = 0
    for (const crumb of this.foodPieces) {
      if (crumb.isEaten || Math.hypot(crumb.x - x, crumb.y - y) > reach)
        continue
      crumb.isEaten = true
      caught += 1
      this.bites += 1
      this.mouthfuls.push({ ...crumb, age: 0, left: 1 })
    }
    this.appetite.take(caught)
    return caught
  }

  /** Sparks fly with every slam of the jaws, and at the last one it is gone. */
  chew(maw: Point, bite: Chewing) {
    const { mouthfuls, waterEffects } = this
    const gone = bite.eaten - this.eaten
    if (gone > 0) {
      const force = 1 + bite.great
      waterEffects.splash(maw.x, maw.y, {
        count: 12 * force,
        force: 260 * force,
        wide: 6,
      })
      waterEffects.ring(maw.x, maw.y, 1.6 * force)
      mouthfuls.splice(0, gone)
    } else if (bite.slams > this.slams) {
      waterEffects.splash(maw.x, maw.y, { count: 9, force: 240, wide: 5 })
      waterEffects.ring(maw.x, maw.y, 0.8)
      const [first] = mouthfuls
      if (first) first.left = Math.max(LEAST_LEFT, first.left * BITTEN)
    }
    this.eaten = bite.eaten
    this.slams = bite.slams
    if (!bite.isFull) this.mouthfuls = []
    for (const [i, one] of this.mouthfuls.entries()) {
      one.age += TICK
      const share = clamp(one.age / 0.12)
      const aside = i === 0 ? 0 : TUCKED
      one.x = mix(one.x, maw.x + Math.cos(i * 2.4) * aside, share)
      one.y = mix(one.y, maw.y + Math.sin(i * 2.4) * aside, share)
    }
  }

  /** Food as it is drawn. A pearl grows with the head that eats it. */
  served({ unit, fit }: { unit: number; fit: number }): DrawnFood[] {
    const pearl = Math.max(9, unit * 0.38)
    const grain = 5 * Math.max(0.8, fit)
    const { mouthfuls } = this
    const whole = (kind: FoodPiece['kind']) =>
      kind === 'pearl' ? pearl : grain
    return [
      ...this.foodPieces
        .filter(({ isEaten }) => !isEaten)
        .map(({ x, y, seed, kind, age }) => ({
          x,
          y,
          seed,
          kind,
          size: whole(kind) * rise(0, 0.22, age),
        })),
      ...mouthfuls.map(({ x, y, seed, kind, age, left }) => ({
        x,
        y,
        seed,
        kind,
        size: whole(kind) * mix(1, CAUGHT, rise(0, 0.12, age)) * left,
      })),
    ]
  }
}

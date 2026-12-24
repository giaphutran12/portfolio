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

const MOST_PIECES = 9
const CAUGHT = 0.62
const BITTEN = 0.74
const LEAST_LEFT = 0.4
const TUCKED = 7

const isAfloat = ({ isEaten }: FoodPiece) => !isEaten

const drawn = ({ x, y, seed, kind }: FoodPiece, size: number): DrawnFood => ({
  x,
  y,
  seed,
  kind,
  size,
})

export class Meal {
  foodPieces: FoodPiece[] = []
  bites = 0
  readonly appetite = new Appetite()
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
    this.foodPieces = this.foodPieces.filter(isAfloat)
    if (this.foodPieces.length >= MOST_PIECES) this.foodPieces.shift()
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
    this.splashAt({ x, y }, [5, 130, 3], 1)
  }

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
    for (const piece of this.foodPieces) {
      piece.age += TICK
      river.flowAt(piece.x, piece.y, flow)
      piece.vx += (flow.x * slow - piece.vx) * TICK * 1.6
      piece.vy += (26 + flow.y * slow - piece.vy) * TICK * 1.6
      piece.x += piece.vx * TICK
      piece.y += piece.vy * TICK + carried
    }
    const low = view.top + view.height * 1.15
    this.foodPieces = this.foodPieces.filter(
      ({ isEaten, y, age }) => !isEaten && y < low && age < 20
    )
  }

  taken(fish: Swimmer, spot: Point) {
    this.bites += 1
    fish.ate = null
    this.splashAt(spot, [9, 210, 6], 1.6)
  }

  fed(leader: Swimmer, piece: Point) {
    this.appetite.take(1)
    this.taken(leader, piece)
  }

  eatAt({ x, y }: Point, reach: number): number {
    let caught = 0
    for (const piece of this.foodPieces) {
      if (piece.isEaten || Math.hypot(piece.x - x, piece.y - y) > reach)
        continue
      piece.isEaten = true
      caught += 1
      this.bites += 1
      this.mouthfuls.push({ ...piece, age: 0, left: 1 })
    }
    this.appetite.take(caught)
    return caught
  }

  chew(jaws: Point, chewing: Chewing) {
    const gone = chewing.eaten - this.eaten
    if (gone > 0) this.swallow(gone, jaws, 1 + chewing.great)
    else if (chewing.slams > this.slams) this.crush(jaws)
    this.eaten = chewing.eaten
    this.slams = chewing.slams
    if (!chewing.isFull) this.mouthfuls = []
    this.holdIn(jaws)
  }

  private swallow(gone: number, jaws: Point, force: number) {
    this.splashAt(jaws, [12 * force, 260 * force, 6], 1.6 * force)
    this.mouthfuls.splice(0, gone)
  }

  private crush(jaws: Point) {
    this.splashAt(jaws, [9, 240, 5], 0.8)
    const [first] = this.mouthfuls
    if (first) first.left = Math.max(LEAST_LEFT, first.left * BITTEN)
  }

  private holdIn(jaws: Point) {
    for (const [i, one] of this.mouthfuls.entries()) {
      one.age += TICK
      const share = clamp(one.age / 0.12)
      const aside = i === 0 ? 0 : TUCKED
      one.x = mix(one.x, jaws.x + Math.cos(i * 2.4) * aside, share)
      one.y = mix(one.y, jaws.y + Math.sin(i * 2.4) * aside, share)
    }
  }

  private splashAt(
    { x, y }: Point,
    [count, force, wide]: [number, number, number],
    ring: number
  ) {
    this.waterEffects.splash(x, y, { count, force, wide })
    this.waterEffects.ring(x, y, ring)
  }

  served({ unit, fit }: { unit: number; fit: number }): DrawnFood[] {
    const whole = {
      pearl: Math.max(9, unit * 0.38),
      grain: 5 * Math.max(0.8, fit),
    }
    const caughtShare = (age: number) => mix(1, CAUGHT, rise(0, 0.12, age))
    return [
      ...this.foodPieces
        .filter(isAfloat)
        .map((piece) =>
          drawn(piece, whole[piece.kind] * rise(0, 0.22, piece.age))
        ),
      ...this.mouthfuls.map((piece) =>
        drawn(piece, whole[piece.kind] * (caughtShare(piece.age) * piece.left))
      ),
    ]
  }
}

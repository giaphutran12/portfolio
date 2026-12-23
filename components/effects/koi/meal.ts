import { JAWS_CLOSE } from './flight'
import { clamp, mix, type Point, rise, turnBetween } from './numbers'
import type { Dice } from './random'
import type { River } from './river'
import type { View } from './room'
import { type Morsel, type Stage, TICK } from './stage'
import type { Crumb, Swimmer } from './swimmer'

const MOST_CRUMBS = 9

/** All the food there is: what floats about, and what is between his jaws. */
export class Meal {
  crumbs: Crumb[] = []
  bites = 0
  /** What lies between his jaws, until they have closed over it. */
  mouthful: Crumb | null = null
  private readonly stage: Stage
  private readonly dice: Dice

  constructor(stage: Stage, dice: Dice) {
    this.stage = stage
    this.dice = dice
  }

  drop({ x, y }: Point, kind: Crumb['kind']) {
    this.crumbs = this.crumbs.filter(({ isEaten }) => !isEaten)
    if (this.crumbs.length >= MOST_CRUMBS) this.crumbs.shift()
    this.crumbs.push({
      x,
      y,
      vx: (this.dice() - 0.5) * 12,
      vy: 0,
      age: 0,
      isEaten: false,
      seed: this.dice(),
      kind,
    })
    this.stage.splash(x, y, { count: 5, force: 130, wide: 3 })
    this.stage.ring(x, y, 1)
  }

  /** It sinks slowly. In the water the river takes it along as well. */
  drift(
    view: View,
    { river, isAir, carried }: { river: River; isAir: boolean; carried: number }
  ) {
    const flow = { x: 0, y: 0 }
    const slow = isAir ? 0 : 0.5
    for (const crumb of this.crumbs) {
      crumb.age += TICK
      river.flowAt(crumb.x, crumb.y, flow)
      crumb.vx += (flow.x * slow - crumb.vx) * TICK * 1.6
      crumb.vy += (26 + flow.y * slow - crumb.vy) * TICK * 1.6
      crumb.x += crumb.vx * TICK
      crumb.y += crumb.vy * TICK + carried
    }
    const low = view.top + view.height * 1.15
    this.crumbs = this.crumbs.filter(
      ({ isEaten, y, age }) => !isEaten && y < low && age < 20
    )
  }

  /** A fish has eaten a grain. */
  taken(fish: Swimmer, { x, y }: Point) {
    this.bites += 1
    fish.ate = null
    this.stage.splash(x, y, { count: 9, force: 210, wide: 6 })
    this.stage.ring(x, y, 1.6)
  }

  eatAt({ x, y }: Point, reach: number): boolean {
    let hasEaten = false
    for (const crumb of this.crumbs) {
      if (crumb.isEaten || Math.hypot(crumb.x - x, crumb.y - y) > reach)
        continue
      crumb.isEaten = true
      hasEaten = true
      this.bites += 1
      this.mouthful = { ...crumb, age: 0 }
    }
    return hasEaten
  }

  /** The jaws close over it, and it is gone. */
  chew(maw: Point) {
    const { mouthful } = this
    if (!mouthful) return
    mouthful.age += TICK
    const share = clamp((mouthful.age / JAWS_CLOSE) * 1.8) ** 0.7
    mouthful.x = mix(mouthful.x, maw.x, share)
    mouthful.y = mix(mouthful.y, maw.y, share)
    if (mouthful.age < JAWS_CLOSE) return
    this.stage.splash(maw.x, maw.y, { count: 12, force: 260, wide: 6 })
    this.stage.ring(maw.x, maw.y, 1.6)
    this.mouthful = null
  }

  /** Crumbs just before the open jaws are drawn in with the air. */
  drawIn(mouth: Point, heading: number, reach: number) {
    for (const crumb of this.crumbs) {
      const dx = mouth.x - crumb.x
      const dy = mouth.y - crumb.y
      const far = Math.hypot(dx, dy) || 1
      const ahead = Math.cos(turnBetween(heading, Math.atan2(-dy, -dx)))
      const pull = rise(reach * 2.1, reach, far) * clamp(ahead * 2)
      const close = rise(reach, reach * 0.5, far)
      const step = Math.min(far, (240 * pull + 520 * close) * TICK)
      crumb.x += (dx / far) * step
      crumb.y += (dy / far) * step
    }
  }

  /** Food as it is drawn. A pearl grows with the head that eats it. */
  served({ unit, fit }: { unit: number; fit: number }): Morsel[] {
    const pearl = Math.max(9, unit * 0.3)
    const grain = 5 * Math.max(0.8, fit)
    const { mouthful } = this
    const seen = this.crumbs.filter(({ isEaten }) => !isEaten)
    if (mouthful) seen.push(mouthful)
    return seen.map((crumb) => ({
      x: crumb.x,
      y: crumb.y,
      seed: crumb.seed,
      kind: crumb.kind,
      size:
        (crumb.kind === 'pearl' ? pearl : grain) *
        (crumb === mouthful ? 1 : rise(0, 0.22, crumb.age)),
    }))
  }
}

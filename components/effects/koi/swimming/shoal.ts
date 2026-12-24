import { TICK } from '@/components/effects/koi/shared/clock'
import { mix } from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'

import type { WindowView } from '@/components/effects/koi/shared/window-view'
import type { River } from '@/components/effects/koi/water/river'
import { characterOf, currentAt, type Pool, Swimmer } from './swimmer'

const UP = -Math.PI / 2

/** What the other fish have to know about the water they are in. */
export interface Waters {
  readonly view: WindowView
  readonly river: River
  readonly dice: Dice
  /** How big a creature is on this screen. */
  readonly fit: number
  pool: () => Pool
  /** Brings a fish in again from below. */
  catchUp: (fish: Swimmer) => void
  /** A body was put down somewhere else, out of view. */
  bodyWasMovedUnseen: boolean
}

/** The other koi. They come and go, the one animal never does. */
export class Shoal {
  readonly fish: Swimmer[] = []
  private spawned = 0
  private readonly waters: Waters

  constructor(waters: Waters) {
    this.waters = waters
  }

  /** Keeps as many of them in the river as are wanted here. */
  stock(wanted: number, isStart: boolean) {
    const { waters, fish: others } = this
    if (others.length < wanted) this.addOne(isStart)
    const pool = waters.pool()
    for (const [i, fish] of others.entries()) {
      fish.isTired = i >= wanted
      if (fish.outOfView(TICK, pool) < 0.3) continue
      if (i >= wanted) {
        others.splice(i, 1)
        waters.bodyWasMovedUnseen = true
        break
      }
      waters.catchUp(fish)
    }
  }

  private addOne(isStart: boolean) {
    const { waters } = this
    const { view, dice, river } = waters
    this.spawned += 1
    const fish = new Swimmer(characterOf(5, this.spawned), {
      x: mix(0.12, 0.88, dice()),
      y: mix(0.25, 0.82, dice()),
    })
    fish.animalBody.scale = waters.fit
    this.fish.push(fish)
    if (!isStart) return waters.catchUp(fish)
    const x = view.width * 0.16
    const y = view.top + view.height * 0.7
    const flow = currentAt(river, { x, y })
    fish.place(x, y, UP + 0.6, fish.length * 0.5, flow)
    waters.bodyWasMovedUnseen = true
  }

  /** `carried` is how far the water moved with the reader in this tick. */
  step(carried: number, isNearFall: boolean) {
    const { waters } = this
    const pool = waters.pool()
    for (const fish of this.fish) {
      fish.animalBody.scale = waters.fit
      fish.carry(carried + this.sweep(fish, isNearFall))
      for (let i = 0; i < 2; i++) fish.step(TICK / 2, pool)
      fish.pose(TICK)
    }
  }

  /** Only one koi climbs the fall. The water takes the others down with it. */
  private sweep(fish: Swimmer, isNearFall: boolean): number {
    fish.swept = fish.isTired && isNearFall ? fish.swept + TICK : 0
    const speed = Math.min(1.5, fish.swept * 1.7) * this.waters.view.height
    return speed * TICK
  }
}

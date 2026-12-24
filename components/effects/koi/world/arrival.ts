import type { LoaderKoi } from '@/components/effects/koi/page-parts/loader-koi'
import { TICK } from '@/components/effects/koi/shared/clock'

import type { Swimmer } from '@/components/effects/koi/swimming/swimmer'

/** So long it glides on straight before it goes its own way. */
const GLIDES = 1.6
/** How slowly, in lengths a second. */
const GLIDE = 0.06
const UP = -Math.PI / 2

interface Waters {
  readonly mainAnimal: Swimmer
  readonly view: { top: number }
  bodyWasMovedUnseen: boolean
  catchUp(fish: Swimmer): void
}

/**
 * The koi of the loading screen swims into the pond. While it is there the real
 * one lies exactly under it. Then it is gone, and the real one swims on.
 */
export class Arrival {
  /** Where the koi of the loading screen is now, if there is one. */
  guide: () => LoaderKoi | null = () => null
  private isLed = false
  private speed = 0
  private glideLeft = 0

  /** True while the koi of the loading screen says where the real one is. */
  leads(waters: Waters): boolean {
    const guide = this.guide()
    if (guide) {
      if (!this.isLed) waters.bodyWasMovedUnseen = true
      this.isLed = true
      this.speed = guide.speed
      layUnder(waters, guide)
      return true
    }
    if (this.isLed) this.letGo(waters)
    else if (this.glideLeft > 0) this.glide(waters)
    return false
  }

  private letGo(waters: Waters) {
    const { mainAnimal, view } = waters
    this.isLed = false
    if (mainAnimal.nose.y < view.top) {
      waters.catchUp(mainAnimal)
      return
    }
    mainAnimal.takeOver(this.speed)
    mainAnimal.order = {
      heading: UP,
      speed: mainAnimal.length * GLIDE,
      power: 0.4,
    }
    this.glideLeft = GLIDES
  }

  private glide({ mainAnimal }: Waters) {
    this.glideLeft -= TICK
    if (this.glideLeft <= 0) mainAnimal.order = null
  }
}

function layUnder({ mainAnimal, view }: Waters, { spine, speed }: LoaderKoi) {
  const { swimmingBody, animalBody, length, skull } = mainAnimal
  const way = spine.map(({ x, y }) => ({ x, y: y + view.top }))
  swimmingBody.reshape({ length, skull, dragon: 0 })
  swimmingBody.lay(way, speed)
  swimmingBody.through = swimmingBody.velocity
  mainAnimal.pose(TICK)
  /** Its photo has quiet fins. They would fly forward when it slows down. */
  animalBody.settle()
}

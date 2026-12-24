import type { LoaderKoi } from '@/components/effects/koi/page-parts/loader-koi'
import { TICK } from '@/components/effects/koi/shared/clock'

import type { Swimmer } from '@/components/effects/koi/swimming/swimmer'

/** So long it glides on straight before it goes its own way. */
const GLIDES = 1.6
/** How slowly, in lengths a second. */
const GLIDE = 0.06
const UP = -Math.PI / 2

interface Waters {
  readonly leader: Swimmer
  readonly view: { top: number }
  jumped: boolean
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
      if (!this.isLed) waters.jumped = true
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
    const { leader, view } = waters
    this.isLed = false
    if (leader.nose.y < view.top) {
      waters.catchUp(leader)
      return
    }
    leader.takeOver(this.speed)
    leader.order = { heading: UP, speed: leader.length * GLIDE, power: 0.4 }
    this.glideLeft = GLIDES
  }

  private glide({ leader }: Waters) {
    this.glideLeft -= TICK
    if (this.glideLeft <= 0) leader.order = null
  }
}

function layUnder({ leader, view }: Waters, { spine, speed }: LoaderKoi) {
  const { swimmingBody, animalBody, length, skull } = leader
  const way = spine.map(({ x, y }) => ({ x, y: y + view.top }))
  swimmingBody.reshape({ length, skull, dragon: 0 })
  swimmingBody.lay(way, speed)
  swimmingBody.through = swimmingBody.velocity
  leader.pose(TICK)
  /** Its photo has quiet fins. They would fly forward when it slows down. */
  animalBody.settle()
}

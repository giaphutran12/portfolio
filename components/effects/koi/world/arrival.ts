import type { LoaderKoi } from '@/components/effects/koi/page-parts/loader-koi'
import { TICK } from '@/components/effects/koi/shared/clock'

import { UP } from '@/components/effects/koi/shared/numbers'
import type { World } from './world'

const GLIDES = 1.6
const GLIDE = 0.06

export class Arrival {
  guide: () => LoaderKoi | null = () => null
  private isLed = false
  private speed = 0
  private glideLeft = 0

  leads(world: World): boolean {
    const guide = this.guide()
    if (guide) {
      if (!this.isLed) world.bodyWasMovedUnseen = true
      this.isLed = true
      this.speed = guide.speed
      layUnder(world, guide)
      return true
    }
    if (this.isLed) this.letGo(world)
    else if (this.glideLeft > 0) this.glide(world)
    return false
  }

  private letGo(world: World) {
    const { mainAnimal, view } = world
    this.isLed = false
    if (mainAnimal.nose.y < view.top) {
      world.catchUp(mainAnimal)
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

  private glide({ mainAnimal }: World) {
    this.glideLeft -= TICK
    if (this.glideLeft <= 0) mainAnimal.order = null
  }
}

function layUnder({ mainAnimal, view }: World, { spine, speed }: LoaderKoi) {
  const { swimmingBody, animalBody, length, skull } = mainAnimal
  const way = spine.map(({ x, y }) => ({ x, y: y + view.top }))
  swimmingBody.reshape({ length, skull })
  swimmingBody.lay(way, speed)
  swimmingBody.through = swimmingBody.velocity
  mainAnimal.pose(TICK)
  animalBody.settle()
}

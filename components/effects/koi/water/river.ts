import { clamp } from '@/components/effects/koi/shared/numbers'

/** Where the falling water is on the page, in pixels of the water. */
export interface Fall {
  top: number
  bottom: number
}

export interface Bed {
  width: number
  height: number
  fall: Fall | null
  /** The page climbs: the river runs from the foot of the fall to the hero. */
  isBelow?: boolean
}

const QUIET = 16
const FAST = 190

export interface Flow {
  x: number
  y: number
}

/** The water of the whole page runs down, and fastest near the fall. */
export class River {
  bed: Bed = { width: 1, height: 1, fall: null }

  /** Lays the river again for a page of this size. */
  lay(bed: Bed) {
    this.bed = bed
  }

  /** How fast the water runs down the page here, pixels a second. */
  speedAt(y: number): number {
    const { fall, height, isBelow } = this.bed
    if (!fall) return QUIET + 40 * clamp((isBelow ? height - y : y) / height)
    if (isBelow ? y < fall.top : y > fall.bottom) return 0
    return QUIET + (FAST - QUIET) * this.nearness(y) ** 1.7
  }

  /** 1 at the fall, 0 at the hero, where the water is quiet. */
  private nearness(y: number): number {
    const { fall, height, isBelow } = this.bed
    if (!fall) return 0
    if (!isBelow) return clamp(y / fall.top)
    return clamp((height - y) / Math.max(1, height - fall.bottom))
  }

  /** The strokes of the river fade out between these two heights. */
  get mouth(): readonly [none: number, all: number] {
    const { fall, isBelow } = this.bed
    if (!fall) return isBelow ? [-1e9, 1 - 1e9] : [1e9, 1e9 - 1]
    if (isBelow) return [fall.bottom - 260, fall.bottom + 120]
    return [fall.top + 260, fall.top - 120]
  }

  /** The current at a spot. */
  flowAt(_x: number, y: number, flow: Flow) {
    flow.x = 0
    flow.y = this.speedAt(y)
  }
}

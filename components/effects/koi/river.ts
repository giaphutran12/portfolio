import { clamp } from './numbers'

/** Where the falling water is on the page, in pixels of the water. */
export interface Fall {
  top: number
  bottom: number
}

export interface Bed {
  width: number
  height: number
  fall: Fall | null
}

const QUIET = 16
const FAST = 190

export interface Flow {
  x: number
  y: number
}

/** The water of the whole page runs down, faster and faster to the fall. */
export class River {
  bed: Bed = { width: 1, height: 1, fall: null }

  /** Lays the river again for a page of this size. */
  lay(bed: Bed) {
    this.bed = bed
  }

  /** How fast the water runs down the page here, pixels a second. */
  speedAt(y: number): number {
    const { fall, height } = this.bed
    if (!fall) return QUIET + 40 * clamp(y / height)
    if (y > fall.bottom) return 0
    return QUIET + (FAST - QUIET) * clamp(y / fall.top) ** 1.7
  }

  /** The current at a spot. */
  flowAt(_x: number, y: number, flow: Flow) {
    flow.x = 0
    flow.y = this.speedAt(y)
  }
}

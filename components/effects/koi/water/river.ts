import { clamp } from '@/components/effects/koi/shared/numbers'

export interface Fall {
  top: number
  bottom: number
}

export interface Bed {
  width: number
  height: number
  fall: Fall | null
  isBelow?: boolean
}

const QUIET = 16
const FAST = 190

export interface Flow {
  x: number
  y: number
}

export class River {
  bed: Bed = { width: 1, height: 1, fall: null }

  lay(bed: Bed) {
    this.bed = bed
  }

  speedAt(y: number): number {
    const { fall, height, isBelow } = this.bed
    if (!fall) return QUIET + 40 * clamp((isBelow ? height - y : y) / height)
    if (isBelow ? y < fall.top : y > fall.bottom) return 0
    const nearFall = isBelow
      ? clamp((height - y) / Math.max(1, height - fall.bottom))
      : clamp(y / fall.top)
    return QUIET + (FAST - QUIET) * nearFall ** 1.7
  }

  get mouth(): readonly [none: number, all: number] {
    const { fall, isBelow } = this.bed
    if (!fall) return isBelow ? [-1e9, 1 - 1e9] : [1e9, 1e9 - 1]
    if (isBelow) return [fall.bottom - 260, fall.bottom + 120]
    return [fall.top + 260, fall.top - 120]
  }

  flowAt(_x: number, y: number, flow: Flow) {
    flow.x = 0
    flow.y = this.speedAt(y)
  }
}

import { climbAt } from './gorge'
import { clamp, mix, rise } from './numbers'
import { makeDice } from './random'

export interface Rock {
  x: number
  y: number
  size: number
}

/** The fall on the page: where the water tips over, and where it lands. */
export interface Fall {
  top: number
  bottom: number
  /** Left and right edge of the falling water. */
  left: number
  right: number
}

export interface Bed {
  width: number
  height: number
  fall: Fall | null
}

const QUIET = 16
const FAST = 190
const LANDING = 620
const GRAVITY = 420
/** Against the rock face the falling water is slower. Fish climb there. */
const AT_THE_ROCK = 0.42

export interface Flow {
  x: number
  y: number
}

/** The water of the whole page: how fast it runs, and the rocks in it. */
export class River {
  bed: Bed = { width: 1, height: 1, fall: null }
  rocks: Rock[] = []

  /** Lays the river again for a page of this size. */
  lay(bed: Bed) {
    this.bed = bed
    const { fall, width } = bed
    const dice = makeDice(11)
    this.rocks = []
    if (!fall) return
    const small = width < 800
    for (let y = fall.top * 0.2; y < fall.top - 900; ) {
      const grown = y / fall.top
      const side = dice() < 0.5 ? 0 : 1
      const size = mix(18, small ? 30 : 58, grown * (0.5 + 0.5 * dice()))
      this.rocks.push({
        x: side
          ? width - size * (0.1 + 0.4 * dice())
          : size * (0.1 + 0.4 * dice()),
        y,
        size,
      })
      y += mix(1500, 620, grown) * (0.7 + 0.6 * dice())
    }
  }

  /** How fast the water runs down the page here, before rocks. */
  speedAt(y: number): number {
    const { fall, height } = this.bed
    if (!fall) return QUIET + 40 * clamp(y / height)
    if (y < fall.top) {
      const near = clamp(y / fall.top)
      return QUIET + (FAST - QUIET) * near ** 1.7
    }
    if (y < fall.bottom) {
      const dropped = y - fall.top
      return Math.min(LANDING, Math.sqrt(FAST * FAST + 2 * GRAVITY * dropped))
    }
    return LANDING * Math.exp(-(y - fall.bottom) / 90) * 0.5
  }

  /** The current at a spot. It parts at a rock and rests behind it. */
  flowAt(x: number, y: number, flow: Flow) {
    const { fall } = this.bed
    const inFall = this.isInFall(y)
    const speed = this.speedAt(y) * (inFall ? AT_THE_ROCK : 1)
    let fx = 0
    let fy = speed
    if (fall && inFall) {
      fx = (this.climbX(y + 20) - this.climbX(y)) * (speed / 50)
    }
    for (const rock of this.rocks) {
      const dy = y - rock.y
      if (dy < -rock.size * 3 || dy > rock.size * 4.5) continue
      const dx = x - rock.x
      const far = Math.hypot(dx, dy)
      const near = rock.size / Math.max(far, rock.size)
      const push = near * near
      fx += ((dx * dy) / (far * far + 1)) * -push * speed * 0.55
      fy += ((dx * dx - dy * dy) / (far * far + 1)) * push * speed * 0.5
      if (dy > 0) {
        const lee =
          rise(rock.size * 1.25, rock.size * 0.4, Math.abs(dx)) *
          rise(rock.size * 4.5, rock.size, dy)
        fy = mix(fy, speed * 0.12, lee)
      }
    }
    flow.x = fx
    flow.y = fy
  }

  /** The middle of the great tongue at this height. */
  climbX(y: number): number {
    const { fall, width } = this.bed
    if (!fall) return width / 2
    const v = (y - fall.top) / (fall.bottom - fall.top)
    return mix(fall.left, fall.right, climbAt(v))
  }

  isInFall(y: number) {
    const { fall } = this.bed
    return fall !== null && y > fall.top && y < fall.bottom
  }
}

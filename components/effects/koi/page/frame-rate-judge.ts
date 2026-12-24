import type { World } from '@/components/effects/koi/world/world'
import { isLogWanted, MotionLog } from './motion-log'

const FRAMES = 80
const SLOW_FRAME = 21
/** Longer than this nobody drew: the page was hidden or held up. */
const HITCH = 250

/**
 * Watches how long frames take and asks for less when they take too long.
 * With localStorage 'pond-log' set to 'yes' it also prints what it sees.
 */
export class Judge {
  private frames: number[] = []
  private slowSpells = 0
  private readonly onSlow: (slowSpells: number, meanMs: number) => void
  private readonly log = isLogWanted() ? new MotionLog() : null

  constructor(onSlow: (slowSpells: number, meanMs: number) => void) {
    this.onSlow = onSlow
  }

  note(elapsedMs: number, scriptMs: number, world: World) {
    if (elapsedMs > HITCH) return
    this.frames.push(elapsedMs)
    this.log?.note(elapsedMs, scriptMs, world)
    if (this.frames.length === FRAMES) this.judge()
  }

  /** One slow moment now and then is no reason to give up. */
  private judge() {
    const mean = this.frames.reduce((sum, ms) => sum + ms, 0) / FRAMES
    this.frames = []
    this.slowSpells = mean < SLOW_FRAME ? 0 : this.slowSpells + 1
    if (this.slowSpells > 0) this.onSlow(this.slowSpells, mean)
  }
}

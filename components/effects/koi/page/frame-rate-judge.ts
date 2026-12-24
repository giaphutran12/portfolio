import type { World } from '@/components/effects/koi/world/world'
import { isLogWanted, MotionLog } from './motion-log'

const SPELL_FRAMES = 80
/** Longer than a hitch nobody drew: the page was hidden or held up. */
const FRAME_MS = { slow: 21, hitch: 250 } as const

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
    if (elapsedMs > FRAME_MS.hitch) return
    this.frames.push(elapsedMs)
    this.log?.note(elapsedMs, scriptMs, world)
    if (this.frames.length === SPELL_FRAMES) this.judge()
  }

  /** One slow moment now and then is no reason to give up. */
  private judge() {
    const mean = this.frames.reduce((sum, ms) => sum + ms, 0) / SPELL_FRAMES
    this.frames = []
    this.slowSpells = mean < FRAME_MS.slow ? 0 : this.slowSpells + 1
    if (this.slowSpells > 0) this.onSlow(this.slowSpells, mean)
  }
}

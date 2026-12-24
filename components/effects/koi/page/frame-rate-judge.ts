import type { World } from '@/components/effects/koi/world/world'

const FRAMES = 80
const SLOW_FRAME = 21
const LOG_KEY = 'pond-log'
const LOG_EVERY = 240

const at = (sorted: readonly number[], share: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0

/**
 * Watches how long frames take and asks for less when they take too long.
 * With localStorage 'pond-log' set to 'yes' it also prints frame times and
 * how the leader moves, so a real machine can be measured.
 */
export class Judge {
  private frames: number[] = []
  private scripts: number[] = []
  private kept: number[] = []
  private angles: number[] = []
  private step = 0
  private onSlow: (step: number, mean: number) => void
  private isLogging: boolean
  private lastSpeed = { x: 0, y: 0 }
  private hardest = 0

  constructor(onSlow: (step: number, mean: number) => void) {
    this.onSlow = onSlow
    this.isLogging = readFlag()
  }

  note(elapsed: number, script: number, world: World) {
    if (elapsed > 250) return
    this.frames.push(elapsed)
    if (this.isLogging) this.measure(elapsed, script, world)
    if (this.frames.length < FRAMES) return
    const mean = this.frames.reduce((sum, ms) => sum + ms, 0) / FRAMES
    this.frames = []
    /** One slow moment now and then is no reason to give up. */
    if (mean < SLOW_FRAME) {
      this.step = 0
      return
    }
    this.step += 1
    this.onSlow(this.step, mean)
  }

  private measure(elapsed: number, script: number, world: World) {
    this.kept.push(elapsed)
    this.scripts.push(script)
    const { vx, vy, heading, beat, bites } = world.facts
    const speed = Math.hypot(vx, vy)
    if (speed > 40) {
      const off = Math.atan2(vy, vx) - heading
      this.angles.push(
        (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * 180) / Math.PI
      )
    }
    const push = Math.hypot(vx - this.lastSpeed.x, vy - this.lastSpeed.y)
    this.hardest = Math.max(this.hardest, (push / Math.max(elapsed, 4)) * 1000)
    this.lastSpeed = { x: vx, y: vy }
    if (this.kept.length < LOG_EVERY) return

    const frames = this.kept.toSorted((a, b) => a - b)
    const scripts = this.scripts.toSorted((a, b) => a - b)
    const angles = this.angles.toSorted((a, b) => a - b)
    const say = (list: readonly number[]) =>
      `${at(list, 0.5).toFixed(1)} median ${at(list, 0.95).toFixed(1)} p95`
    console.info(
      `[koi] frame ms ${say(frames)} | script ms ${say(scripts)} | ${beat} ${speed.toFixed(0)} px/s, bites ${bites} | angle to its path ${say(angles)} | hardest push ${this.hardest.toFixed(0)} px/s2`
    )
    this.kept = []
    this.scripts = []
    this.angles = []
    this.hardest = 0
  }
}

function readFlag() {
  try {
    return window.localStorage.getItem(LOG_KEY) === 'yes'
  } catch {
    return false
  }
}

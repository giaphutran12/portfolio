import { clamp, turnBetween } from '@/components/effects/koi/shared/numbers'
import type { World } from '@/components/effects/koi/world/world'

const LOG_KEY = 'pond-log'
const LOG_EVERY = 240

export function isLogWanted() {
  try {
    return window.localStorage.getItem(LOG_KEY) === 'yes'
  } catch {
    return false
  }
}

function spread(values: readonly number[]) {
  const sorted = values.toSorted((a, b) => a - b)
  const last = Math.max(0, sorted.length - 1)
  const at = (share: number) =>
    (sorted[clamp(Math.floor(sorted.length * share), 0, last)] ?? 0).toFixed(1)
  return `${at(0.5)} median ${at(0.95)} p95`
}

/** Prints frame times and how the leader moves, to measure a real machine. */
export class MotionLog {
  private frames: number[] = []
  private scripts: number[] = []
  private angles: number[] = []
  private hardest = 0
  private lastSpeed = { x: 0, y: 0 }

  note(elapsedMs: number, scriptMs: number, { facts }: World) {
    this.frames.push(elapsedMs)
    this.scripts.push(scriptMs)
    this.noteMotion(elapsedMs, facts)
    if (this.frames.length >= LOG_EVERY) this.print(facts)
  }

  private noteMotion(elapsedMs: number, { vx, vy, heading }: World['facts']) {
    if (Math.hypot(vx, vy) > 40) {
      const off = Math.abs(turnBetween(heading, Math.atan2(vy, vx)))
      this.angles.push((off * 180) / Math.PI)
    }
    const push = Math.hypot(vx - this.lastSpeed.x, vy - this.lastSpeed.y)
    const seconds = Math.max(elapsedMs, 4) / 1000
    this.hardest = Math.max(this.hardest, push / seconds)
    this.lastSpeed = { x: vx, y: vy }
  }

  private print({ vx, vy, beat, bites }: World['facts']) {
    const speed = Math.hypot(vx, vy).toFixed(0)
    console.info(
      `[koi] frame ms ${spread(this.frames)} | script ms ${spread(this.scripts)} | ${beat} ${speed} px/s, bites ${bites} | angle to its path ${spread(this.angles)} | hardest push ${this.hardest.toFixed(0)} px/s2`
    )
    this.frames = []
    this.scripts = []
    this.angles = []
    this.hardest = 0
  }
}

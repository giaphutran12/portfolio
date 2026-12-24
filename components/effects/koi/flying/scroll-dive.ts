import { clamp, mix, rise } from '@/components/effects/koi/shared/numbers'

const STARTS = 550
const STOPS = 220
const FULL = 8000
const FASTEST = 9000
const NOTICES = 0.45
const FORGETS = 0.3
export const BRAKING = 0.5
const LOW = [0.63, 0.73] as const
const HIGH = [0.37, 0.28] as const
const ROOF = 172

export class ScrollDive {
  pageSpeed = 0
  direction: 1 | -1 = 1
  isOn = false
  braking = 0

  sense(moved: number, seconds: number) {
    const speed = clamp(moved / seconds, -FASTEST, FASTEST)
    const isMore = speed * this.pageSpeed < 0 || Math.abs(speed) > this.speed
    this.pageSpeed += (speed - this.pageSpeed) * (isMore ? NOTICES : FORGETS)
    this.braking = Math.max(0, this.braking - seconds)
    const isTurned = this.pageSpeed * this.direction < 0
    if (this.speed > STARTS || (this.isOn && isTurned && this.speed > STOPS)) {
      this.direction = this.pageSpeed > 0 ? 1 : -1
      this.isOn = true
      this.braking = 0
    } else if (this.isOn && this.speed < STOPS) {
      this.isOn = false
      this.braking = BRAKING
    }
  }

  get speed() {
    return Math.abs(this.pageSpeed)
  }

  get power() {
    return rise(STARTS * 0.8, FULL, this.speed)
  }

  get isBusy() {
    return this.isOn || this.braking > 0
  }

  placeIn(height: number): number {
    const [from, to] = this.direction > 0 ? LOW : HIGH
    const place = height * mix(from, to, this.power)
    return this.direction > 0
      ? place
      : Math.max(place, Math.min(ROOF, height * 0.39))
  }
}

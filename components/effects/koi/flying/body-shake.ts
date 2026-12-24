import { easeToward } from '@/components/effects/koi/shared/easing'
import { mix, rise } from '@/components/effects/koi/shared/numbers'

const SECONDS = 0.75
const REACHES_TAIL_SECONDS = 0.55
const BEATS_PER_SECOND = 3.8
const FAR = 0.85
const STOPS = 14

export const FASTEST_SHAKE = FAR * BEATS_PER_SECOND * Math.PI * 2

export class BodyShake {
  private age = Number.POSITIVE_INFINITY
  private strength = 0
  private wasWanted = false

  want(isWanted: boolean) {
    if (isWanted && !this.wasWanted) {
      this.age = 0
      this.strength = 1
    }
    this.wasWanted = isWanted
  }

  get isOn(): boolean {
    return this.age < SECONDS + REACHES_TAIL_SECONDS
  }

  get place(): number {
    return (this.age - SECONDS / 2) / REACHES_TAIL_SECONDS
  }

  step(seconds: number) {
    this.age += seconds
  }

  fade(seconds: number) {
    this.age += seconds
    this.strength = easeToward(this.strength, 0, STOPS, seconds)
  }

  at(share: number): number {
    const age = this.age - share * REACHES_TAIL_SECONDS
    if (age <= 0 || age >= SECONDS) return 0
    const swell =
      rise(0, SECONDS * 0.25, age) * rise(SECONDS, SECONDS * 0.6, age)
    const far = FAR * mix(1, 0.7, share) * swell * this.strength
    return far * Math.sin(age * BEATS_PER_SECOND * Math.PI * 2)
  }
}

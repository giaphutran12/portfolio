/** A seeded dice: the same seed always gives the same life. */
export type Dice = () => number

export function makeDice(seed: number): Dice {
  let state = Math.floor(seed * 2_654_435_761) >>> 0 || 1
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** A bell-shaped roll around 0. */
export function bell(dice: Dice): number {
  const far = Math.sqrt(-2 * Math.log(Math.max(1e-9, dice())))
  return far * Math.cos(2 * Math.PI * dice())
}

/**
 * A value that wanders smoothly and is always pulled home
 * (an Ornstein-Uhlenbeck walk, smoothed once more so it has no corners).
 */
export class Wander {
  value = 0
  private rough = 0
  private dice: Dice
  spread: number
  memory: number

  constructor(dice: Dice, spread: number, memory: number) {
    this.dice = dice
    this.spread = spread
    this.memory = memory
    this.rough = bell(dice) * spread
    this.value = this.rough
  }

  step(seconds: number): number {
    const { memory, spread } = this
    this.rough += (-this.rough / memory) * seconds
    this.rough += spread * Math.sqrt((2 * seconds) / memory) * bell(this.dice)
    this.value +=
      (this.rough - this.value) * Math.min(1, (seconds * 3) / memory)
    return this.value
  }
}

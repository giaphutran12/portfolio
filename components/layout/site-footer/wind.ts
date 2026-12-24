import { mix, smoothstep } from './numbers'

export type Dice = () => number

/** A throw between two numbers. The higher the power, the more low ones. */
export const throwIn = (
  dice: Dice,
  [low, high]: readonly [number, number],
  power = 1
) => mix(low, high, dice() ** power)

interface Gust {
  /** Where its front is. Behind that it dies down over `long`. */
  front: number
  long: number
  speed: number
  force: number
  /** Which strip of the ground it runs over, 0 far to 1 near. */
  lane: number
  breadth: number
}

const STARTS_AT = -0.1
const FRONT_IS_SOFT_OVER = 0.12

/** Gusts that run over the ground, with quiet between them. */
export class Wind {
  private readonly gusts: Gust[] = []
  private calmSeconds = 0

  constructor(
    private readonly wide: number,
    private readonly dice: Dice
  ) {
    this.rise()
  }

  blow(seconds: number) {
    this.calmSeconds -= seconds
    if (this.calmSeconds <= 0) this.rise()
    for (const gust of this.gusts) gust.front += gust.speed * seconds
    if (this.isFirstGone()) this.gusts.shift()
  }

  /** How hard it blows at a place, 0 to about 1. */
  at(x: number, deep: number): number {
    let most = 0
    for (const { front, long, lane, breadth, force } of this.gusts) {
      const behind = front - x
      if (behind < 0) continue
      const along =
        smoothstep(0, FRONT_IS_SOFT_OVER, behind) * Math.exp(-behind / long)
      const across = Math.exp(-(((deep - lane) / breadth) ** 2))
      most = Math.max(most, force * along * across)
    }
    return most
  }

  private isFirstGone(): boolean {
    const [first] = this.gusts
    return first !== undefined && first.front > this.wide + first.long * 4
  }

  private rise() {
    const dice = this.dice
    const force = throwIn(dice, [0.55, 1.05], 0.8)
    this.gusts.push({
      front: STARTS_AT,
      long: throwIn(dice, [0.25, 0.9]),
      speed: throwIn(dice, [0.34, 0.62]) * (0.6 + 0.5 * force),
      force,
      lane: throwIn(dice, [0.25, 0.8]),
      breadth: throwIn(dice, [0.16, 0.42]),
    })
    /** Often two or three run close together, and then it is quiet. */
    const isCloseBehind = dice() < 0.5
    this.calmSeconds = throwIn(dice, isCloseBehind ? [0.3, 1] : [1.6, 3.6])
  }
}

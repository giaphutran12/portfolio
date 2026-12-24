import { chance, PETALS } from './fallen'
import { lastsFor } from './flight'

export interface Falling {
  petal: number
  /** On its way for so long, of so many seconds in all. */
  since: number
  lasts: number
}

/** The first petals are already on their way, all still high over the floor. */
const FIRST_ARE_AT_MOST = 0.5

const secondsLeft = ({ since, lasts }: Falling) => lasts - since
const hasLanded = ({ since, lasts }: Falling) => since >= lasts

/**
 * Petals fall, land and stay. Each one that lands makes room for one new petal
 * in the air. It remembers at most PETALS numbers, however long it runs.
 */
export class PetalFall {
  /** The first one is the next to land. */
  readonly air: Falling[] = []
  /** What lies there, in the order it landed: the last one lies on top. */
  readonly lying = new Set<number>()
  private next = 0

  /** Moves all of them on, and tells which ones have just landed. */
  pass(seconds: number, inAir: number): number[] {
    this.fillAir(inAir)
    for (const one of this.air) one.since += seconds
    const landed = this.air.filter(hasLanded)
    for (const one of landed) this.land(one, inAir)
    this.air.sort((a, b) => secondsLeft(a) - secondsLeft(b))
    return landed.map(({ petal }) => petal)
  }

  private fillAir(inAir: number) {
    while (this.air.length < inAir) {
      this.air.push(this.letGo(chance(this.next, 'start') * FIRST_ARE_AT_MOST))
    }
  }

  private letGo(startsAt: number): Falling {
    const petal = this.next
    this.next = (petal + 1) % PETALS
    const lasts = lastsFor(petal)
    return { petal, since: startsAt * lasts, lasts }
  }

  private land(one: Falling, inAir: number) {
    this.lying.delete(one.petal)
    this.lying.add(one.petal)
    const isSurplus = this.air.length > inAir
    const next = isSurplus ? [] : [this.letGo(0)]
    this.air.splice(this.air.indexOf(one), 1, ...next)
  }
}

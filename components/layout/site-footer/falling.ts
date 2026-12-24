import { chance, PETALS } from './fallen'
import { lastsFor } from './flight'

export interface Falling {
  petal: number
  since: number
  lasts: number
}

const FIRST_ARE_AT_MOST = 0.5

const secondsLeft = ({ since, lasts }: Falling) => lasts - since
const hasLanded = ({ since, lasts }: Falling) => since >= lasts

export class PetalFall {
  readonly air: Falling[] = []
  readonly lying = new Set<number>()
  private next = 0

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

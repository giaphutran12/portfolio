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

/**
 * Petals fall, land and stay. Each one that lands makes room for one new petal
 * in the air. It remembers at most PETALS numbers, however long it runs.
 */
export function petalFall() {
  let next = 0
  const air: Falling[] = []
  /** What lies there, in the order it landed: the last one lies on top. */
  const lying = new Set<number>()

  const letGo = (startsAt: number): Falling => {
    const petal = next
    next = (next + 1) % PETALS
    const lasts = lastsFor(petal)
    return { petal, since: startsAt * lasts, lasts }
  }

  const land = (petal: number) => {
    lying.delete(petal)
    lying.add(petal)
  }

  return {
    /** The first one is the next to land. */
    air: air as readonly Falling[],
    lying: lying as ReadonlySet<number>,
    /** Moves all of them on, and tells which ones have just landed. */
    pass(seconds: number, inAir: number): number[] {
      while (air.length < inAir) {
        air.push(letGo(chance(next, 156) * FIRST_ARE_AT_MOST))
      }
      const landed: number[] = []
      for (const one of air) {
        one.since += seconds
        if (one.since >= one.lasts) landed.push(one.petal)
      }
      for (const petal of landed) {
        land(petal)
        const gone = air.findIndex((one) => one.petal === petal)
        if (air.length > inAir) air.splice(gone, 1)
        else air[gone] = letGo(0)
      }
      air.sort((a, b) => a.lasts - a.since - (b.lasts - b.since))
      return landed
    },
  }
}

export type PetalFall = ReturnType<typeof petalFall>

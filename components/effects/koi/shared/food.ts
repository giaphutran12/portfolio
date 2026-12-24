import type { Point } from './numbers'

export interface Crumb extends Point {
  vx: number
  vy: number
  age: number
  isEaten: boolean
  seed: number
  /** Round grains for a koi. A dragon hunts the burning pearl. */
  kind: 'grain' | 'pearl'
}

/** A piece of food for the painter. */
export interface Morsel extends Point {
  size: number
  seed: number
  kind: Crumb['kind']
}

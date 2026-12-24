import type { Crumb } from '@/components/effects/koi/swimming/swimmer'
import type { Point } from './numbers'

export const TICK = 1 / 60

/** A piece of food for the painter. */
export interface Morsel extends Point {
  size: number
  seed: number
  kind: Crumb['kind']
}

/** What the world asks of the painter: thrown water, ink, rings. */
export interface Stage {
  splash: (
    x: number,
    y: number,
    plan: {
      count: number
      force: number
      wide?: number
      up?: number
      size?: number
    }
  ) => void
  ring: (x: number, y: number, force: number) => void
  /** A stroke of wind. */
  streak: (x: number, y: number, way: number, reach: number) => void
}

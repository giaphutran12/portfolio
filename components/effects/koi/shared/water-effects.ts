/** What the world asks of the painter: thrown water, ink, rings. */
export interface WaterEffects {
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

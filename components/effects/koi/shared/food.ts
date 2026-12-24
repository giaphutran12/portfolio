import type { Point } from './numbers'

export interface FoodPiece extends Point {
  vx: number
  vy: number
  age: number
  isEaten: boolean
  seed: number
  kind: 'grain' | 'pearl'
}

export interface DrawnFood extends Point {
  size: number
  seed: number
  kind: FoodPiece['kind']
}

import { chance } from './fallen'
import { clamp, mix } from './numbers'

export interface Flight {
  aside: number
  up: number
  lean: readonly [number, number, number, number]
  lit: number
}

const QUICKEST = 5.5
const SLOWEST = 8.5
const SETTLES = 0.3
const COMES_OUT = 0.16
const SWING = 0.16
const SWINGS = 1.6

export const lastsFor = (petal: number) =>
  mix(QUICKEST, SLOWEST, chance(petal, 'pace'))

function fallenBy(share: number): number {
  const even = 1 - SETTLES / 2
  if (share < 1 - SETTLES) return share / even
  return 1 - (1 - share) ** 2 / (2 * SETTLES * even)
}

function turned(angle: number, petal: number): Flight['lean'] {
  const y = 0.8 * chance(petal, 'axisY')
  const z = 0.9 * chance(petal, 'axisZ')
  const long = Math.hypot(1, y, z)
  const [nx, ny, nz] = [1 / long, y / long, z / long]
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return [
    cos + nx * nx * (1 - cos),
    nx * ny * (1 - cos) + nz * sin,
    nx * ny * (1 - cos) - nz * sin,
    cos + ny * ny * (1 - cos),
  ]
}

export function flightOf(petal: number, share: number, drop: number): Flight {
  const still = clamp(share)
  const left = 1 - still
  const side = chance(petal, 'side') > 0.5 ? 1 : -1
  const swing = Math.sin(
    (still * SWINGS + chance(petal, 'swing')) * Math.PI * 2
  )
  return {
    aside:
      side * drop * (swing * SWING * (1 - still ** 2) ** 2 + 0.2 * left ** 2),
    up: drop * (1 - fallenBy(still)),
    lean: turned(side * (6 + chance(petal, 'roll') * 5) * left ** 2, petal),
    lit: Math.min(1, still / COMES_OUT),
  }
}

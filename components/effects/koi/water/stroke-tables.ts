import { chance, mix } from '@/components/effects/koi/shared/numbers'
import type { CopyRow } from './passes'

const RIVER_STRANDS = 96
const SPRAYS = 300
const FOAMS = 13

/** On the sheet the rail is drawn on: the middle of the fall, and its foot. */
const MIDDLE = 1390
const LANDS = 1996

/** The strokes of the fall: place from its middle, half width, top, load, speed. */
// biome-ignore format: a table reads best in rows
const FALL: readonly (readonly [number, number, number, number, number])[] = [
  [-58, 12, 420, 0.40, 1.0], [56, 10, 380, 0.36, 0.92],
  [-71, 6, 520, 0.14, 1.15], [-42, 4, 610, 0.02, 1.2],
  [40, 4, 560, 0.0, 1.25], [69, 6, 480, 0.16, 1.05],
  [81, 3.4, 660, -0.06, 1.3], [-85, 3.4, 700, -0.08, 1.3],
  [-30, 2.2, 740, -0.18, 1.4], [28, 2, 700, -0.2, 1.45],
  [8, 1.4, 820, -0.26, 1.5], [93, 2.2, 860, -0.18, 1.35],
  [-98, 2.2, 900, -0.2, 1.35], [-12, 1.4, 780, -0.28, 1.5],
]

const rowsOf = (count: number, rowAt: (i: number) => CopyRow) =>
  Array.from({ length: count }, (_, i) => rowAt(i))

/** Strands stand closer together toward both edges of the page. */
export const riverStrands = () =>
  rowsOf(RIVER_STRANDS, (i) => {
    const inward = chance(i * 3.9) ** 1.7 * 0.5
    const across = chance(i * 2.7) < 0.5 ? inward : 1 - inward
    const length = mix(170, 460, chance(i * 1.31))
    const thick = chance(i * 6.1) ** 3
    return [
      ...[across, chance(i * 5.3), 1, chance(i * 7.9)],
      ...[0, length, mix(1, 10, thick), mix(0.9, 0.7, thick)],
    ]
  })

export const fallStrokes = () =>
  FALL.map(([x, half, top, load, speed], i) => [
    ...[x, half, top, LANDS + 6],
    ...[chance(i * 3.7 + 1), speed, load, 0],
  ])

/** Every third one is a drop, the others are thin strokes. */
export const sprayStrokes = () =>
  rowsOf(SPRAYS, (i) => {
    const isDrop = i % 3 === 0
    const side = chance(i * 1.7) * 2 - 1
    const wild = chance(i * 2.9)
    const low = chance(i * 4.1) ** 0.6
    const x = MIDDLE + side * mix(10, 86, chance(i * 3.3))
    const y = LANDS + 6 - 8 * chance(i * 7.7)
    const half = isDrop ? mix(0.35, 0.95, wild) : mix(0.7, 2.7, wild ** 1.8)
    const heading = -Math.PI / 2 + side * mix(0.3, 1.5, low)
    const force = isDrop
      ? mix(80, 165, wild)
      : mix(46, 128, wild) * mix(0.8, 1.25, low)
    const life = mix(0.7, 1.2, chance(i * 6.7))
    const long = isDrop ? 0.03 : mix(0.2, 0.44, chance(i * 8.3))
    return [x, y, half, chance(i * 5.9), heading, force, life, long]
  })

export const foamStrokes = () =>
  rowsOf(FOAMS, (i) => {
    const side = (i / (FOAMS - 1)) * 2 - 1
    const far = Math.abs(side)
    const y = LANDS + 5 - 7 * (1 - far)
    return [
      ...[MIDDLE + side * 108, y, mix(38, 30, far), mix(25, 9, far)],
      ...[chance(i * 5.1), 0, 0, 0],
    ]
  })

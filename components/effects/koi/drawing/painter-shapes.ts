import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
} from 'three'
import { chance, mix } from '@/components/effects/koi/shared/numbers'
import type { Shape } from './packed-shapes'

/** Tufts of hair on the body: hard ones on the back and the edges, soft ones between. */
const TUFTS = { ridge: 260, edges: 760, locks: 420 } as const
const BACK = Math.PI / 2

type ColumnPlan = readonly [name: string, isShare: boolean]

const HEAD_COLUMNS: readonly ColumnPlan[] = [
  ['koi', true],
  ['root', true],
  ['reach_', true],
  ['koiWay', true],
  ['way', true],
  ['open', true],
]
const LEG_COLUMNS: readonly ColumnPlan[] = [
  ['spot', true],
  ['way', true],
  ['bone', false],
  ['open', true],
]

export const headShapeOf = (head: Shape) => shapeOf(head, HEAD_COLUMNS)
export const legShapeOf = (leg: Shape) => shapeOf(leg, LEG_COLUMNS)

function shapeOf(
  { corners, columns }: Shape,
  plans: readonly ColumnPlan[]
): BufferGeometry {
  const shape = new BufferGeometry()
  shape.setIndex(new BufferAttribute(corners, 1))
  for (const [i, [name, isShare]] of plans.entries()) {
    const column = columns[i]
    if (!column) throw new Error(`the baked shape has no ${name}`)
    shape.setAttribute(
      name,
      new BufferAttribute(column.data, column.wide, isShare)
    )
  }
  return shape
}

function gridInto<T extends BufferGeometry>(
  shape: T,
  steps: number,
  sides: number,
  low: number
): T {
  const spots: number[] = []
  const corners: number[] = []
  for (let step = 0; step <= steps; step++) {
    for (let side = 0; side <= sides; side++) {
      spots.push(step / steps, mix(low, 1, side / sides))
      if (step < steps && side < sides) {
        const a = step * (sides + 1) + side
        const b = a + sides + 1
        corners.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  shape.setIndex(new BufferAttribute(new Uint16Array(corners), 1))
  shape.setAttribute('grid', new BufferAttribute(new Float32Array(spots), 2))
  return shape
}

export const tubeShape = () => gridInto(new BufferGeometry(), 300, 20, 0)

const stripShape = (steps: number) =>
  gridInto(new InstancedBufferGeometry(), steps, 1, -1)

/** Room for so many copies. Which of them are drawn is told every frame. */
function addCopies(
  shape: InstancedBufferGeometry,
  most: number,
  widths: Record<string, number>
): InstancedBufferGeometry {
  for (const [name, wide] of Object.entries(widths)) {
    const numbers = new InstancedBufferAttribute(
      new Float32Array(most * wide),
      wide
    )
    numbers.setUsage(DynamicDrawUsage)
    shape.setAttribute(name, numbers)
  }
  shape.instanceCount = 0
  return shape
}

export const strokesShape = (most: number) =>
  addCopies(stripShape(56), most, { strands: 4, more: 4 })

/** A square for each piece of food. */
export function foodShape(most: number): InstancedBufferGeometry {
  const shape = new InstancedBufferGeometry()
  shape.setAttribute(
    'corner',
    new BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2)
  )
  shape.setIndex([0, 1, 2, 2, 1, 3])
  return addCopies(shape, most, { morsel: 3, kind: 2 })
}

interface Tuft {
  /** Where along the body, and where around it. */
  share: number
  turn: number
  long: number
  wide: number
  sweep: number
  seed: number
  isEdge?: boolean
  isSoft?: boolean
}

function ridgeTuft(i: number): Tuft {
  const wild = chance(i * 1.37)
  const big = i % 3 === 0 ? 1 : 0.6
  return {
    share: 0.012 + 0.95 * ((i + wild * 0.7) / TUFTS.ridge),
    turn: BACK + (chance(i * 4.7) - 0.5) * 0.7,
    long: big * mix(1.05, 1.6, chance(i * 2.9)),
    wide: mix(0.16, 0.27, wild) * (0.55 + 0.45 * big),
    sweep: mix(0.56, 0.74, chance(i * 5.3)),
    seed: chance(i * 7.7),
  }
}

function edgeTuft(i: number): Tuft {
  const wild = chance(i * 6.1 + 0.4)
  const big = i % 5 < 2 ? 1 : 0.6
  return {
    share: 0.02 + 0.97 * ((i + wild) / TUFTS.edges),
    turn: i % 2 ? 1 : -1,
    long: big * mix(0.75, 1.35, chance(i * 3.3)),
    wide: mix(0.1, 0.2, chance(i * 9.1)) * (0.6 + 0.4 * big),
    sweep: mix(0.7, 0.86, wild),
    seed: chance(i * 8.3),
    isEdge: true,
  }
}

/** Long soft hair between the hard tufts. The wind plays with this. */
function softLock(i: number): Tuft {
  const wild = chance(i * 2.7 + 0.9)
  const isEdge = i % 3 > 0
  const side = i % 3 === 1 ? 1 : -1
  return {
    share: 0.015 + 0.93 * ((i + wild) / TUFTS.locks),
    turn: isEdge ? side : BACK + (chance(i * 3.9) - 0.5) * 0.9,
    long: mix(1.3, 2.3, chance(i * 6.7)) * (i % 3 === 2 ? 0.7 : 1),
    wide: mix(0.07, 0.13, wild),
    sweep: mix(0.8, 0.94, chance(i * 4.3)),
    seed: chance(i * 9.7),
    isEdge,
    isSoft: true,
  }
}

const copyColumn = (rows: number[][]) =>
  new InstancedBufferAttribute(new Float32Array(rows.flat()), 4)

/** Flames along the back, and torn strokes along both edges of the body. */
export function furShape(): InstancedBufferGeometry {
  const tufts = [
    ...Array.from({ length: TUFTS.ridge }, (_, i) => ridgeTuft(i)),
    ...Array.from({ length: TUFTS.edges }, (_, i) => edgeTuft(i)),
    ...Array.from({ length: TUFTS.locks }, (_, i) => softLock(i)),
  ]
  const shape = stripShape(9)
  shape.setAttribute(
    'root',
    copyColumn(
      tufts.map(({ share, turn, long, wide }) => [share, turn, long, wide])
    )
  )
  shape.setAttribute(
    'more',
    copyColumn(
      tufts.map(({ sweep, seed, isEdge, isSoft }) => [
        sweep,
        seed,
        isEdge ? 1 : 0,
        isSoft ? 1 : 0,
      ])
    )
  )
  shape.instanceCount = tufts.length
  return shape
}

/**
 * The two baked meshes as files. Every corner is stored as the step from the
 * corner before it, one number after the other, so they pack small.
 */
export interface Column {
  /** Numbers for each corner. */
  wide: number
  data: Int16Array | Int8Array
}

export interface Shape {
  count: number
  corners: Uint16Array
  columns: Column[]
}

const MAGIC = 0x62_65_73_74
const HEADER_WORDS = 4

const even = (bytes: number) => bytes + (bytes % 2)

const previousOf = ({ data, wide }: Column, i: number) =>
  i >= wide ? (data[i - wide] ?? 0) : 0

function stepsOf(column: Column, count: number) {
  const { data, wide } = column
  const steps = data.slice()
  for (const [i, value] of data.entries()) {
    const place = (i % wide) * count + Math.floor(i / wide)
    steps[place] = value - previousOf(column, i)
  }
  return steps
}

function columnFrom(steps: Column['data'], wide: number, count: number) {
  const column: Column = { wide, data: steps.slice() }
  for (let i = 0; i < steps.length; i++) {
    const step = steps[(i % wide) * count + Math.floor(i / wide)] ?? 0
    column.data[i] = previousOf(column, i) + step
  }
  return column
}

export function packShape({ count, corners, columns }: Shape): Uint8Array {
  const header = [MAGIC, count, corners.length, columns.length]
  const kinds = columns.map(
    ({ wide, data }) => wide * 16 + data.BYTES_PER_ELEMENT
  )
  const pieces = [
    new Uint32Array([...header, ...kinds]),
    corners.map((corner, i) => corner - (corners[i - 1] ?? 0)),
    ...columns.map((column) => stepsOf(column, count)),
  ]
  const size = pieces.reduce((sum, { byteLength }) => sum + even(byteLength), 0)
  const file = new Uint8Array(size)
  let at = 0
  for (const { buffer, byteOffset, byteLength } of pieces) {
    file.set(new Uint8Array(buffer, byteOffset, byteLength), at)
    at += even(byteLength)
  }
  return file
}

export function unpackShape(file: ArrayBuffer): Shape {
  const [magic, count = 0, cornerCount = 0, columnCount = 0] = new Uint32Array(
    file,
    0,
    HEADER_WORDS
  )
  if (magic !== MAGIC) throw new Error('this is not a baked shape')
  const kinds = new Uint32Array(file, HEADER_WORDS * 4, columnCount)
  let at = (HEADER_WORDS + columnCount) * 4
  const take = (bytes: number) => {
    const piece = file.slice(at, at + bytes)
    at += even(bytes)
    return piece
  }
  const corners = new Uint16Array(take(cornerCount * 2))
  for (let i = 1; i < cornerCount; i++) {
    corners[i] = (corners[i] ?? 0) + (corners[i - 1] ?? 0)
  }
  const columns = Array.from(kinds, (kind) => {
    const wide = kind >> 4
    const bytesEach = kind & 15
    const raw = take(count * wide * bytesEach)
    const steps = bytesEach === 1 ? new Int8Array(raw) : new Int16Array(raw)
    return columnFrom(steps, wide, count)
  })
  return { count, corners, columns }
}

/** Numbers in a file to units of the body. */
export const HEAD_SCALE = 10_000
export const LEG_SCALE = 30_000

/** What a corner of the head belongs to. */
export const HEAD_PART = { face: 0, antler: 1, mane: 2, beard: 3 } as const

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

const even = (bytes: number) => bytes + (bytes % 2)

export function packShape({ count, corners, columns }: Shape): Uint8Array {
  const head = new Uint32Array([
    MAGIC,
    count,
    corners.length,
    columns.length,
    ...columns.map(
      ({ wide, data }) => wide * 16 + (data instanceof Int8Array ? 1 : 2)
    ),
  ])
  const pieces: ArrayBufferView[] = [head]
  const steps = corners.map((corner, i) => corner - (corners[i - 1] ?? 0))
  pieces.push(steps)
  for (const { wide, data } of columns) {
    const out = data.slice()
    for (let part = 0; part < wide; part++) {
      for (let i = 0; i < count; i++) {
        const now = data[i * wide + part] ?? 0
        const last = i > 0 ? (data[(i - 1) * wide + part] ?? 0) : 0
        out[part * count + i] = now - last
      }
    }
    pieces.push(out)
  }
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
  const [magic, count = 0, total = 0, wide = 0] = new Uint32Array(file, 0, 4)
  if (magic !== MAGIC) throw new Error('this is not a baked shape')
  const kinds = new Uint32Array(file, 16, wide)
  let at = 16 + wide * 4
  const corners = new Uint16Array(file.slice(at, at + total * 2))
  for (let i = 1; i < total; i++) {
    corners[i] = (corners[i] ?? 0) + (corners[i - 1] ?? 0)
  }
  at += even(total * 2)
  const columns = Array.from(kinds, (kind): Column => {
    const parts = kind >> 4
    const bytes = kind & 15
    const raw = file.slice(at, at + count * parts * bytes)
    at += even(count * parts * bytes)
    const steps = bytes === 1 ? new Int8Array(raw) : new Int16Array(raw)
    const data =
      bytes === 1 ? new Int8Array(steps.length) : new Int16Array(steps.length)
    for (let part = 0; part < parts; part++) {
      for (let i = 0; i < count; i++) {
        const last = i > 0 ? (data[(i - 1) * parts + part] ?? 0) : 0
        data[i * parts + part] = last + (steps[part * count + i] ?? 0)
      }
    }
    return { wide: parts, data }
  })
  return { count, corners, columns }
}

/** Numbers in a file to units of the body. */
export const HEAD_SCALE = 10_000
export const LEG_SCALE = 30_000

/** What a corner of the head belongs to. */
export const HEAD_PART = { face: 0, antler: 1, mane: 2, beard: 3 } as const

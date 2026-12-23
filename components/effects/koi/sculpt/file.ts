/** The baked head as a file: every stage, squeezed small. */
export interface HeadFile {
  /** From koi to dragon. Skins hold a normal and the relief. */
  stages: { spots: Int16Array; skins: Int8Array }[]
  kinds: Uint8Array
  onJaw: Uint8Array
  triangles: Uint16Array
  /** Short strokes: the corner each grows from, then way, length, width, jaw. */
  roots: Uint16Array
  ways: Int8Array
}

export const SPOT_SCALE = 3000
export const WAY_SIZE = 6
const MAGIC = 0x6b6f69

/** Neighbouring stages look alike, so only the difference is stored. */
export function packHead(head: HeadFile): Uint8Array<ArrayBuffer> {
  const count = head.kinds.length
  const pieces: ArrayBufferView[] = [
    new Uint32Array([
      MAGIC,
      head.stages.length,
      count,
      head.triangles.length,
      head.roots.length,
    ]),
  ]
  let lastSpots = new Int16Array(count * 3)
  let lastSkins = new Int8Array(count * 4)
  for (const { spots, skins } of head.stages) {
    pieces.push(
      byColumn(
        spots.map((v, i) => v - (lastSpots[i] ?? 0)),
        3
      )
    )
    pieces.push(
      byColumn(
        skins.map((v, i) => v - (lastSkins[i] ?? 0)),
        4
      )
    )
    lastSpots = new Int16Array(spots)
    lastSkins = new Int8Array(skins)
  }
  const steps = head.triangles.map((v, i) => v - (head.triangles[i - 3] ?? 0))
  pieces.push(head.kinds, head.onJaw, steps, head.roots, head.ways)

  const size = pieces.reduce((sum, { byteLength }) => sum + even(byteLength), 0)
  const file = new Uint8Array(size)
  let at = 0
  for (const { buffer, byteOffset, byteLength } of pieces) {
    file.set(new Uint8Array(buffer, byteOffset, byteLength), at)
    at += even(byteLength)
  }
  return file
}

export function unpackHead(file: ArrayBuffer): HeadFile {
  const [magic, stageCount = 0, count = 0, corners = 0, tufts = 0] =
    new Uint32Array(file, 0, 5)
  if (magic !== MAGIC) throw new Error('this is not a baked head')
  let at = 20
  const take = (bytes: number) => {
    const from = at
    at += even(bytes)
    return file.slice(from, from + bytes)
  }
  const stages: HeadFile['stages'] = []
  for (let stage = 0; stage < stageCount; stage++) {
    const spots = byRow(new Int16Array(take(count * 6)), 3)
    const skins = byRow(new Int8Array(take(count * 4)), 4)
    const last = stages.at(-1)
    if (last) {
      for (let i = 0; i < spots.length; i++) {
        spots[i] = (spots[i] ?? 0) + (last.spots[i] ?? 0)
      }
      for (let i = 0; i < skins.length; i++) {
        skins[i] = (skins[i] ?? 0) + (last.skins[i] ?? 0)
      }
    }
    stages.push({ spots, skins })
  }
  const kinds = new Uint8Array(take(count))
  const onJaw = new Uint8Array(take(count))
  const triangles = new Uint16Array(take(corners * 2))
  for (let i = 3; i < triangles.length; i++) {
    triangles[i] = (triangles[i] ?? 0) + (triangles[i - 3] ?? 0)
  }
  const roots = new Uint16Array(take(tufts * 2))
  const ways = new Int8Array(take(tufts * WAY_SIZE))
  return { stages, kinds, onJaw, triangles, roots, ways }
}

const even = (bytes: number) => bytes + (bytes % 2)

function byColumn<T extends Int16Array | Int8Array>(rows: T, wide: number): T {
  const found = rows.slice() as T
  const count = rows.length / wide
  for (let i = 0; i < rows.length; i++) {
    found[(i % wide) * count + Math.floor(i / wide)] = rows[i] ?? 0
  }
  return found
}

function byRow<T extends Int16Array | Int8Array>(columns: T, wide: number): T {
  const found = columns.slice() as T
  const count = columns.length / wide
  for (let i = 0; i < columns.length; i++) {
    found[i] = columns[(i % wide) * count + Math.floor(i / wide)] ?? 0
  }
  return found
}

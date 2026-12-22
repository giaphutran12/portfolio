/** Floats per corner: x, y, along, across, then the eight `Paint` numbers. */
export const CORNER_SIZE = 12

export const KIND = { body: 0, fin: 1, stroke: 2, head: 3 } as const

/**
 * What a brush puts down. `light` runs from ink to cream and `warm` from
 * neutral to persimmon. The page decides the final colours.
 */
export interface Paint {
  kind: number
  light: number
  warm: number
  alpha: number
  seed: number
  length: number
  width: number
  dragon: number
}

const FIRST_ROOM = 24_000

/** Collects one triangle strip for everything that swims. */
export class Mesh {
  data = new Float32Array(FIRST_ROOM * CORNER_SIZE)
  corners = 0
  private isJoining = false

  clear() {
    this.corners = 0
    this.isJoining = false
  }

  /** Starts a new shape, joined to the last one by invisible triangles. */
  begin() {
    if (this.corners > 0) {
      this.repeatLast()
      this.isJoining = true
    }
  }

  corner(x: number, y: number, along: number, across: number, paint: Paint) {
    this.write(x, y, along, across, paint)
    if (this.isJoining) {
      this.isJoining = false
      this.write(x, y, along, across, paint)
    }
  }

  private write(
    x: number,
    y: number,
    along: number,
    across: number,
    paint: Paint
  ) {
    if ((this.corners + 2) * CORNER_SIZE > this.data.length) {
      const larger = new Float32Array(this.data.length * 2)
      larger.set(this.data)
      this.data = larger
    }
    const { data } = this
    const at = this.corners * CORNER_SIZE
    data[at] = x
    data[at + 1] = y
    data[at + 2] = along
    data[at + 3] = across
    data[at + 4] = paint.kind
    data[at + 5] = paint.light
    data[at + 6] = paint.warm
    data[at + 7] = paint.alpha
    data[at + 8] = paint.seed
    data[at + 9] = paint.length
    data[at + 10] = paint.width
    data[at + 11] = paint.dragon
    this.corners += 1
  }

  private repeatLast() {
    const at = this.corners * CORNER_SIZE
    this.data.copyWithin(at, at - CORNER_SIZE, at)
    this.corners += 1
  }
}

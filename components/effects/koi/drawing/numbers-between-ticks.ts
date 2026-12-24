import type { Rows } from '@/components/effects/koi/body/animal-body'
import { mix } from '@/components/effects/koi/shared/numbers'

export class NumbersBetweenTicks implements Rows {
  readonly width: number
  data: Float32Array<ArrayBuffer>
  readonly mixed: Float32Array<ArrayBuffer>
  private before: Float32Array<ArrayBuffer>

  constructor(width: number, height: number) {
    this.width = width
    this.data = new Float32Array(width * height * 4)
    this.before = new Float32Array(this.data.length)
    this.mixed = new Float32Array(this.data.length)
  }

  /** A new tick begins: this tick becomes the last one. */
  turn() {
    const { data, before } = this
    this.data = before
    this.before = data
  }

  /** Something was put down elsewhere, so there is no way in between. */
  hold() {
    this.before.set(this.data)
  }

  protected mixRows(rows: number, share: number) {
    const { mixed, data, before, width } = this
    const count = rows * width * 4
    for (let i = 0; i < count; i++) {
      mixed[i] = mix(before[i] ?? 0, data[i] ?? 0, share)
    }
  }
}

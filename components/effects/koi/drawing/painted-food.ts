import type { InstancedBufferAttribute, Texture } from 'three'
import type { DrawnFood } from '@/components/effects/koi/shared/food'
import { mix } from '@/components/effects/koi/shared/numbers'
import * as ink from './hair-shaders'
import {
  type PaintedMesh,
  type PictureArea,
  paintedMesh,
  setValues,
  type Uniforms,
} from './painter-materials'
import { foodShape } from './painter-shapes'

const MOST_FOOD = 12

export class PaintedFood {
  private readonly shape = foodShape(MOST_FOOD)
  private readonly uniforms: Uniforms
  readonly mesh: PaintedMesh
  private now: readonly DrawnFood[] = []
  private before: readonly DrawnFood[] = []

  constructor(brush: Texture) {
    this.uniforms = {
      size: { value: [1, 1] },
      top: { value: 0 },
      brush: { value: brush },
      clock: { value: 0 },
    }
    this.mesh = paintedMesh(this.shape, {
      vertex: ink.FOOD_VERTEX,
      fragment: ink.FOOD_FRAGMENT,
      uniforms: this.uniforms,
      isSoft: true,
    })
  }

  record(food: readonly DrawnFood[]) {
    this.before = this.now
    this.now = food
  }

  place({ size, top }: PictureArea, clock: number, share: number) {
    this.mesh.visible = this.now.length > 0
    if (!this.mesh.visible) return
    setValues(this.uniforms, { size, top, clock })
    const count = Math.min(this.now.length, MOST_FOOD)
    for (let i = 0; i < count; i++) this.placePiece(i, share)
    this.column('morsel').needsUpdate = true
    this.column('kind').needsUpdate = true
    this.shape.instanceCount = count
  }

  private placePiece(i: number, share: number) {
    const now = this.now[i] as DrawnFood
    const was = this.before.find(({ seed }) => seed === now.seed) ?? now
    this.column('morsel').setXYZ(
      i,
      mix(was.x, now.x, share),
      mix(was.y, now.y, share),
      mix(was.size, now.size, share)
    )
    this.column('kind').setXY(i, now.kind === 'pearl' ? 1 : 0, now.seed)
  }

  private column(name: 'morsel' | 'kind') {
    return this.shape.getAttribute(name) as InstancedBufferAttribute
  }

  drop() {
    this.shape.dispose()
  }
}

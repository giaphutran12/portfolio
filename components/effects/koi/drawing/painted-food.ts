import type { InstancedBufferAttribute, Texture } from 'three'
import type { DrawnFood } from '@/components/effects/koi/shared/food'
import { mix } from '@/components/effects/koi/shared/numbers'
import type { PictureArea } from './animal-painter'
import * as ink from './hair-shaders'
import { paintedMesh, setValues, type Uniforms } from './painter-materials'
import { foodShape } from './painter-shapes'

const MOST_FOOD = 12

/** Grains and pearls, between where they were and where they are. */
export class PaintedFood {
  private readonly shape = foodShape(MOST_FOOD)
  private readonly uniforms: Uniforms
  readonly mesh: ReturnType<typeof paintedMesh>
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
    const spots = this.shape.getAttribute('morsel') as InstancedBufferAttribute
    const kinds = this.shape.getAttribute('kind') as InstancedBufferAttribute
    const drawn = this.now.slice(0, MOST_FOOD)
    for (const [i, now] of drawn.entries()) {
      const was = this.before.find(({ seed }) => seed === now.seed) ?? now
      spots.setXYZ(
        i,
        mix(was.x, now.x, share),
        mix(was.y, now.y, share),
        mix(was.size, now.size, share)
      )
      kinds.setXY(i, now.kind === 'pearl' ? 1 : 0, now.seed)
    }
    spots.needsUpdate = true
    kinds.needsUpdate = true
    this.shape.instanceCount = drawn.length
  }

  drop() {
    this.shape.dispose()
  }
}

import type { InstancedBufferAttribute, InstancedBufferGeometry } from 'three'
import type { AnimalBody } from '@/components/effects/koi/body/animal-body'
import type { Growing } from '@/components/effects/koi/body/strand-plans'
import { chance, mix } from '@/components/effects/koi/shared/numbers'
import { strokesShape } from './painter-shapes'

const MOST_STROKES = 260
const GROWN_ENOUGH = 0.02

/** How the shader paints a stroke. */
const STROKE_KIND = { lock: 0, whisker: 1, fin: 2 } as const

interface Stroke {
  kind: keyof typeof STROKE_KIND
  from: number
  to: number
  wide: number
  seed: number
  /** Where between the two strands a lock lies. */
  lane?: number
  long?: number
  /** Which ray of the fin. */
  ray?: number
}

interface Rays {
  first: number
  count: number
}

/** Fins, tail, whiskers and loose hair, eight numbers for each stroke. */
export class SoftStrokes {
  readonly shape: InstancedBufferGeometry = strokesShape(MOST_STROKES)
  private count = 0

  /** `firstRope` is the row where the strands of this animal begin. */
  list(body: AnimalBody, firstRope: number) {
    this.count = 0
    for (const { group, row } of body.groups()) {
      const rays = { first: firstRope + row, count: group.plans.length }
      this.addGroup(group.grows, rays, body)
    }
    this.column('strands').needsUpdate = true
    this.column('more').needsUpdate = true
    this.shape.instanceCount = this.count
  }

  private addGroup(grows: Growing, rays: Rays, body: AnimalBody) {
    const { growth, seed } = body
    if (grows === 'whiskers') this.addWhisker(rays, body)
    else if (grows === 'mane') this.addLocks(rays, body)
    else if (growth[grows] > GROWN_ENOUGH) this.addFin(rays, seed)
  }

  private addFin({ first, count }: Rays, seed: number) {
    for (let i = 0; i < count - 1; i++) {
      const from = first + i
      this.add({ kind: 'fin', from, to: from + 1, wide: 1, seed, ray: i + 0.5 })
    }
  }

  private addWhisker({ first }: Rays, { growth, seed, head }: AnimalBody) {
    const wide = head.frame.unit * mix(0.024, 0.036, growth.whiskers)
    this.add({ kind: 'whisker', from: first, to: first, wide, seed })
  }

  private addLocks({ first, count }: Rays, { growth, seed, head }: AnimalBody) {
    if (growth.mane <= GROWN_ENOUGH) return
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) {
        const wild = chance(seed + first * 3 + i * 1.7 + k * 4.3)
        const isMain = k === 0
        this.add({
          kind: 'lock',
          from: first + i,
          to: first + Math.min(count - 1, i + 1),
          lane: isMain ? 0 : k * 0.16 + wild * 0.12,
          wide:
            head.frame.unit *
            (isMain ? 0.15 : 0.07) *
            mix(0.7, 1.2, wild) *
            growth.mane,
          seed: chance(i * 5.9 + k * 2.1 + first),
          long: mix(0.55, 1, chance(k * 3.9 + i)),
        })
      }
    }
  }

  private add(stroke: Stroke) {
    if (this.count >= MOST_STROKES) return
    const { kind, from, to, wide, seed, lane = 0, long = 1, ray = 0 } = stroke
    const { count } = this
    this.column('strands').setXYZW(count, from, to, lane, STROKE_KIND[kind])
    this.column('more').setXYZW(count, wide, seed, long, ray)
    this.count += 1
  }

  private column(name: 'strands' | 'more') {
    return this.shape.getAttribute(name) as InstancedBufferAttribute
  }
}

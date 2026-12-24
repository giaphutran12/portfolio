import type { BufferGeometry, InstancedBufferGeometry, Texture } from 'three'
import {
  type AnimalBody,
  HINGE,
  JAW_SHUTS,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import { BONES } from '@/components/effects/koi/body/leg-skeleton'
import { chance, mix } from '@/components/effects/koi/shared/numbers'
import type { PictureArea } from './animal-painter'
import * as hair from './hair-shaders'
import {
  type Look,
  type PaintedMesh,
  paintedMesh,
  setValues,
  type Uniforms,
} from './painter-materials'
import { SoftStrokes } from './painter-strokes'
import * as skin from './skin-shaders'

/** Black around everything, so a coil stands clear of the one behind it. */
const OUTLINE_PX = 1.3
const MOST_BLOWS = 1.4

/** What all animals share: their shapes, the brush, and the numbers of all bodies. */
export interface PaintBox {
  tube: BufferGeometry
  head: BufferGeometry
  leg: BufferGeometry
  fur: InstancedBufferGeometry
  brush: Texture
  bones: Texture
  ropes: Texture
}

interface PaintedLeg {
  meshes: PaintedMesh[]
  bones: Float32Array
  uniforms: Uniforms
}

const poseOf = ({ head, legs }: AnimalBody) => {
  const { ahead, up, side, at, unit } = head.frame
  return {
    turn: [...ahead, ...up, ...side],
    at,
    unit,
    jaw: head.jaw,
    late: head.late,
    nod: head.nod,
    bones: legs.map(({ shape }) => shape.bones.slice()),
  }
}

type Pose = ReturnType<typeof poseOf>

const mixLists = (
  from: readonly number[],
  to: readonly number[],
  share: number
) => to.map((value, i) => mix(from[i] ?? value, value, share))

const outlined = (shape: BufferGeometry, look: Look) => [
  paintedMesh(shape, look, OUTLINE_PX),
  paintedMesh(shape, look),
]

/** The parts one animal is painted from. */
export class PaintedAnimal {
  readonly meshes: readonly PaintedMesh[]
  private readonly body: AnimalBody
  private readonly uniforms: Uniforms
  private readonly legs: readonly PaintedLeg[]
  private readonly fur: PaintedMesh
  private readonly strokes = new SoftStrokes()
  private now: Pose | null = null
  private before: Pose | null = null

  constructor(body: AnimalBody, box: PaintBox) {
    this.body = body
    this.uniforms = uniformsOf(body, box)
    const { uniforms } = this
    this.legs = body.legs.map((_, i) => legOf(box.leg, uniforms, i))
    this.fur = paintedMesh(box.fur, {
      vertex: hair.FUR_VERTEX,
      fragment: hair.FUR_FRAGMENT,
      uniforms,
      isSoft: true,
    })
    this.meshes = [
      ...outlined(box.tube, {
        vertex: skin.BODY_VERTEX,
        fragment: skin.BODY_FRAGMENT,
        uniforms,
      }),
      ...outlined(box.head, {
        vertex: skin.HEAD_VERTEX,
        fragment: skin.HEAD_FRAGMENT,
        uniforms,
      }),
      ...this.legs.flatMap(({ meshes }) => meshes),
      this.fur,
      paintedMesh(this.strokes.shape, {
        vertex: hair.RIBBON_VERTEX,
        fragment: hair.RIBBON_FRAGMENT,
        uniforms,
        isSoft: true,
      }),
    ]
    this.hide()
  }

  hide() {
    for (const mesh of this.meshes) mesh.visible = false
  }

  /** Takes note of the head and the legs, once a tick. */
  record(hasJumped: boolean) {
    const now = poseOf(this.body)
    this.before = hasJumped ? now : (this.now ?? now)
    this.now = now
  }

  /** Lays it out between the last two ticks. `row` and `firstRope` are its places in the sheets. */
  place(
    { size, top }: PictureArea,
    { row, firstRope }: { row: number; firstRope: number },
    share: number
  ) {
    for (const mesh of this.meshes) mesh.visible = true
    setValues(this.uniforms, { size, top, row })
    this.showGrowth()
    this.strokes.list(this.body, firstRope)
    const { now, before } = this
    if (!(now && before)) return
    this.poseHead(before, now, share)
    for (const [i, leg] of this.legs.entries()) {
      this.poseLeg(leg, i, before.bones[i], now.bones[i], share)
    }
  }

  private showGrowth() {
    const { growth, clock, breeze, canGrow, spine } = this.body
    const { x, y } = breeze
    this.fur.visible = growth.ridge > 0.01
    setValues(this.uniforms, {
      long_: growth.length,
      grown: growth.coat,
      amount: growth.ridge,
      grow: [growth.skull, growth.antlers, growth.mane, 0],
      skull: growth.skull,
      fire: growth.eyes,
      mark: canGrow ? growth.mark : 0,
      lost: spine[0]?.faded ?? 0,
      clock,
      breeze: [x, y],
      stir: [clock, Math.min(MOST_BLOWS, Math.hypot(x, y)), 0],
    })
  }

  private poseHead(before: Pose, now: Pose, share: number) {
    const between = (part: 'unit' | 'jaw' | 'nod') =>
      mix(before[part], now[part], share)
    const nod = between('nod')
    setValues(this.uniforms, {
      turn: mixLists(before.turn, now.turn, share),
      at: mixLists(before.at, now.at, share),
      late: mixLists(before.late, now.late, share),
      unit: between('unit'),
      jaw: [...HINGE, (1 - between('jaw')) * JAW_SHUTS],
      bend: [-nod * 1.1, -nod - 0.12],
    })
  }

  private poseLeg(
    { meshes, bones, uniforms }: PaintedLeg,
    i: number,
    before: Float32Array | undefined,
    now: Float32Array | undefined,
    share: number
  ) {
    const { body } = this
    const isThere = (body.growth.legs[i]?.grown ?? 0) > 0.001
    for (const mesh of meshes) mesh.visible = isThere
    if (!(isThere && before && now)) return
    for (let k = 0; k < bones.length; k++) {
      bones[k] = mix(before[k] ?? 0, now[k] ?? 0, share)
    }
    const seat = body.seatOf(i)
    const spot = body.spine[Math.round(seat * (SPINE_POINTS - 1))]
    setValues(uniforms, {
      reach_: body.halfAt(seat) * 0.35,
      lost: spot?.faded ?? 0,
    })
  }

  drop() {
    this.strokes.shape.dispose()
    for (const { material } of this.meshes) material.dispose()
  }
}

const uniformsOf = (
  { seed }: AnimalBody,
  { brush, bones, ropes }: PaintBox
): Uniforms => ({
  size: { value: [1, 1] },
  top: { value: 0 },
  row: { value: 0 },
  brush: { value: brush },
  bones: { value: bones },
  ropes: { value: ropes },
  seed: { value: seed },
  patches: { value: chance(seed * 3.1) },
  long_: { value: 1 },
  grown: { value: 0 },
  amount: { value: 0 },
  clock: { value: 0 },
  breeze: { value: [0, 0] },
  turn: { value: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
  at: { value: [0, 0, 0] },
  unit: { value: 1 },
  jaw: { value: [...HINGE, 0] },
  grow: { value: [0, 0, 0, 0] },
  late: { value: [0, 0, 0] },
  stir: { value: [0, 0, 0] },
  bend: { value: [0, 0] },
  skull: { value: 0 },
  fire: { value: 0 },
  mark: { value: 0 },
  lost: { value: 0 },
})

function legOf(shape: BufferGeometry, shared: Uniforms, i: number): PaintedLeg {
  const bones = new Float32Array(16 * BONES)
  const uniforms = {
    ...shared,
    bones: { value: bones },
    seed: { value: i * 0.31 },
    lost: { value: 0 },
    reach_: { value: 0 },
  }
  const look = {
    vertex: skin.LEG_VERTEX,
    fragment: skin.LEG_FRAGMENT,
    uniforms,
  }
  return { meshes: outlined(shape, look), bones, uniforms }
}

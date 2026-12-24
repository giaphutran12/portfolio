import {
  Camera,
  DataTexture,
  ExternalTexture,
  FloatType,
  LinearMipmapLinearFilter,
  NearestFilter,
  RGBAFormat,
  Scene,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import {
  type AnimalBody,
  KNOTS,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import type { DrawnFood } from '@/components/effects/koi/shared/food'
import { breathe, type Texture } from './graphics'
import { NumbersBetweenTicks } from './numbers-between-ticks'
import type { Shape } from './packed-shapes'
import { type PaintBox, PaintedAnimal } from './painted-animal'
import { PaintedFood } from './painted-food'
import type { PictureArea } from './painter-materials'
import { furShape, headShapeOf, legShapeOf, tubeShape } from './painter-shapes'

const MOST_ROWS = { bones: 10, ropes: 208 } as const
const BONE_ROWS = 2

interface Program {
  isReady: () => boolean
  getUniforms: () => unknown
  getAttributes: () => unknown
}

class SheetForThree extends NumbersBetweenTicks {
  readonly texture: DataTexture

  constructor(width: number, height: number) {
    super(width, height)
    this.texture = new DataTexture(
      this.mixed,
      width,
      height,
      RGBAFormat,
      FloatType
    )
    this.texture.minFilter = NearestFilter
    this.texture.magFilter = NearestFilter
    this.texture.needsUpdate = true
  }

  send(rows: number, share: number) {
    this.mixRows(rows, share)
    this.texture.needsUpdate = true
  }
}

function openRenderer(gl: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({
    canvas: gl.canvas as HTMLCanvasElement,
    context: gl,
    antialias: false,
    powerPreference: 'high-performance',
  })
  renderer.debug.checkShaderErrors = false
  renderer.autoClear = false
  renderer.sortObjects = false
  return renderer
}

export class Painter {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new Camera()
  private target: WebGLRenderTarget | null = null
  private readonly bones = new SheetForThree(SPINE_POINTS, MOST_ROWS.bones)
  private readonly ropes = new SheetForThree(KNOTS, MOST_ROWS.ropes)
  private readonly box: PaintBox
  private readonly animals = new Map<AnimalBody, PaintedAnimal>()
  private readonly food: PaintedFood

  constructor(
    gl: WebGL2RenderingContext,
    brush: WebGLTexture,
    { head, leg }: { head: Shape; leg: Shape }
  ) {
    this.renderer = openRenderer(gl)
    this.scene.matrixAutoUpdate = false
    this.scene.matrixWorldAutoUpdate = false
    this.box = {
      tube: tubeShape(),
      head: headShapeOf(head),
      leg: legShapeOf(leg),
      fur: furShape(),
      brush: new ExternalTexture(brush),
      bones: this.bones.texture,
      ropes: this.ropes.texture,
    }
    this.food = new PaintedFood(this.box.brush)
    this.scene.add(this.food.mesh)
  }

  resize(width: number, height: number, samples: number) {
    this.target?.dispose()
    this.target = new WebGLRenderTarget(width, height, {
      samples,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
    })
  }

  add(body: AnimalBody): PaintedAnimal {
    const known = this.animals.get(body)
    if (known) return known
    const animal = new PaintedAnimal(body, this.box)
    this.animals.set(body, animal)
    this.scene.add(...animal.meshes, this.food.mesh)
    return animal
  }

  async ready(tell: (share: number) => void) {
    const { renderer, scene, camera } = this
    renderer.resetState()
    renderer.compile(scene, camera)
    const programs = (renderer.info.programs ?? []) as unknown as Program[]
    const waiting = new Set(programs)
    while (waiting.size > 0) {
      const done = [...waiting].find((program) => program.isReady())
      if (done) {
        waiting.delete(done)
        done.getUniforms()
        done.getAttributes()
      }
      tell(1 - waiting.size / programs.length)
      await breathe()
    }
  }

  record(
    bodies: readonly AnimalBody[],
    hasJumped: boolean,
    food: readonly DrawnFood[]
  ) {
    const { bones, ropes } = this
    this.food.record(food)
    bones.turn()
    ropes.turn()
    let rope = 0
    for (const [i, body] of bodies.entries()) {
      body.writeBones(bones, i * BONE_ROWS)
      rope = body.writeStrands(ropes, rope)
      this.add(body).record(hasJumped)
    }
    if (!hasJumped) return
    bones.hold()
    ropes.hold()
  }

  draw(bodies: readonly AnimalBody[], area: PictureArea, share: number) {
    if (!this.target) return
    for (const animal of this.animals.values()) animal.hide()
    let firstRope = 0
    for (const [i, body] of bodies.entries()) {
      this.add(body).place(area, { row: i * BONE_ROWS, firstRope }, share)
      firstRope += body.strandCount
    }
    this.food.place(area, bodies[0]?.clock ?? 0, share)
    this.bones.send(bodies.length * BONE_ROWS, share)
    this.ropes.send(firstRope, share)
    this.renderInto(this.target)
  }

  private renderInto(target: WebGLRenderTarget) {
    const { renderer } = this
    renderer.resetState()
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.clear(true, true, false)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(null)
    renderer.resetState()
  }

  get picture(): Texture | null {
    const { target, renderer } = this
    if (!target) return null
    const { __webglTexture: texture } = renderer.properties.get(
      target.texture
    ) as { __webglTexture?: WebGLTexture }
    if (!texture) return null
    return { texture, width: target.width, height: target.height }
  }

  drop() {
    const { tube, head, leg, fur, bones, ropes } = this.box
    for (const animal of this.animals.values()) animal.drop()
    for (const part of [tube, head, leg, fur, bones, ropes]) part.dispose()
    this.food.drop()
    this.target?.dispose()
    this.renderer.dispose()
  }
}

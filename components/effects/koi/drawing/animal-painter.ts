import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  CustomBlending,
  DataTexture,
  DoubleSide,
  ExternalTexture,
  FloatType,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type IUniform,
  LinearMipmapLinearFilter,
  Mesh,
  NearestFilter,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import {
  type AnimalBody,
  HINGE,
  JAW_SHUTS,
  KNOTS,
  type Rows,
  SPINE_POINTS,
} from '@/components/effects/koi/body/animal-body'
import { BONES } from '@/components/effects/koi/body/leg-skeleton'
import type { DrawnFood } from '@/components/effects/koi/shared/food'
import { chance, mix } from '@/components/effects/koi/shared/numbers'

import * as ink from './animal-shaders'
import { breathe, type Texture } from './graphics'
import type { Shape } from './packed-shapes'

const MOST_FIGURES = 5
const ROPE_ROWS = 208
const MOST_STROKES = 260
const MOST_FOOD = 12
/** Black around everything, so a coil stands clear of the one behind it. */
const OUTLINE = 1.3
const RIDGE = 260
const EDGES = 760
const LOCKS = 420

/** What Three.js knows about a shader, and its types do not say. */
interface Program {
  isReady: () => boolean
  getUniforms: () => unknown
  getAttributes: () => unknown
}

interface Uniforms {
  [name: string]: IUniform
}

/** Numbers for the card, and where they stood one tick earlier. */
class Notes implements Rows {
  readonly width: number
  readonly texture: DataTexture
  data: Float32Array
  private before: Float32Array
  private mixed: Float32Array

  constructor(width: number, height: number) {
    this.width = width
    const count = width * height * 4
    this.data = new Float32Array(count)
    this.before = new Float32Array(count)
    this.mixed = new Float32Array(count)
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

  turn() {
    const { data, before } = this
    this.data = before
    this.before = data
  }

  hold() {
    this.before.set(this.data)
  }

  send(rows: number, share: number) {
    const { mixed, data, before, width } = this
    const count = rows * width * 4
    for (let i = 0; i < count; i++) {
      const from = before[i] ?? 0
      mixed[i] = from + ((data[i] ?? 0) - from) * share
    }
    this.texture.needsUpdate = true
  }
}

interface Pose {
  head: number[]
  bones: Float32Array[]
}

/** The parts one animal is painted from. Every part has its own numbers. */
interface Puppet {
  meshes: Mesh[]
  shared: Uniforms
  body: Uniforms
  head: Uniforms
  legs: Uniforms[]
  legMeshes: Mesh[]
  fur: Mesh
  furAmount: IUniform<number>
  furClock: IUniform<number>
  furBreeze: IUniform<[number, number]>
  grown: IUniform<number>
  strokes: InstancedBufferGeometry
  now: Pose | null
  before: Pose | null
}

export interface PictureArea {
  size: readonly [number, number]
  /** The page pixel at the top edge of the picture. */
  top: number
}

/**
 * Paints koi and dragon with Three.js, in the graphics context the water
 * already uses. It paints into a picture of its own; the pond lays that
 * picture over the page.
 */
export class Painter {
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new Camera()
  private target: WebGLRenderTarget | null = null
  readonly brush: ExternalTexture
  private bones = new Notes(SPINE_POINTS, MOST_FIGURES * 2)
  private ropes = new Notes(KNOTS, ROPE_ROWS)
  private tube: BufferGeometry
  private headShape: BufferGeometry
  private legShape: BufferGeometry
  private furShape: InstancedBufferGeometry
  private puppets = new Map<AnimalBody, Puppet>()
  private food: { mesh: Mesh; shape: InstancedBufferGeometry; look: Uniforms }
  private meal: readonly DrawnFood[] = []
  private mealBefore: readonly DrawnFood[] = []

  constructor(
    gl: WebGL2RenderingContext,
    brush: WebGLTexture,
    { head, leg }: { head: Shape; leg: Shape }
  ) {
    const canvas = gl.canvas as HTMLCanvasElement
    this.renderer = new WebGLRenderer({
      canvas,
      context: gl,
      antialias: false,
      powerPreference: 'high-performance',
    })
    this.renderer.debug.checkShaderErrors = false
    this.renderer.autoClear = false
    this.renderer.sortObjects = false
    this.scene.matrixAutoUpdate = false
    this.scene.matrixWorldAutoUpdate = false
    this.brush = new ExternalTexture(brush)
    this.tube = grid(300, 20)
    this.headShape = shapeOf(head, [
      ['koi', true],
      ['root', true],
      ['reach_', true],
      ['koiWay', true],
      ['way', true],
      ['open', true],
    ])
    this.legShape = shapeOf(leg, [
      ['spot', true],
      ['way', true],
      ['bone', false],
      ['open', true],
    ])
    this.furShape = furOf()
    this.food = this.foodOf()
  }

  private foodOf() {
    const shape = morsels()
    const look: Uniforms = {
      size: { value: [1, 1] },
      top: { value: 0 },
      brush: { value: this.brush },
      clock: { value: 0 },
    }
    const mesh = new Mesh(
      shape,
      this.material(
        ink.FOOD_VERTEX,
        ink.FOOD_FRAGMENT,
        { ...look, swell: { value: 0 } },
        { isSoft: true }
      )
    )
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    this.scene.add(mesh)
    return { mesh, shape, look }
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

  private material(
    vertex: string,
    fragment: string,
    uniforms: Uniforms,
    { isSoft = false } = {}
  ) {
    const precision =
      'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\n'
    return new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: precision + vertex,
      fragmentShader: precision + fragment,
      uniforms,
      side: DoubleSide,
      depthTest: true,
      depthWrite: !isSoft,
      transparent: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      premultipliedAlpha: true,
    })
  }

  /** Builds the parts for one animal. Done ahead, not in the middle of a move. */
  add(figure: AnimalBody): Puppet {
    const known = this.puppets.get(figure)
    if (known) return known
    const { scene, brush, bones, ropes } = this
    const shared: Uniforms = {
      size: { value: [1, 1] },
      top: { value: 0 },
      brush: { value: brush },
      seed: { value: figure.seed },
      row: { value: 0 },
      bones: { value: bones.texture },
    }
    const put = (
      shape: BufferGeometry,
      vertex: string,
      fragment: string,
      own: Uniforms,
      soft = false
    ) => {
      const made: Mesh[] = []
      for (const swell of soft ? [0] : [OUTLINE, 0]) {
        const mesh = new Mesh(
          shape,
          this.material(
            vertex,
            fragment,
            { ...shared, ...own, swell: { value: swell } },
            { isSoft: soft }
          )
        )
        mesh.frustumCulled = false
        mesh.matrixAutoUpdate = false
        scene.add(mesh)
        made.push(mesh)
      }
      return made
    }
    const body: Uniforms = {
      long_: { value: 1 },
      patches: { value: chance(figure.seed * 3.1) },
      grown: { value: 0 },
    }
    const head: Uniforms = {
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
    }
    const meshes = [
      ...put(this.tube, ink.BODY_VERTEX, ink.BODY_FRAGMENT, body),
      ...put(this.headShape, ink.HEAD_VERTEX, ink.HEAD_FRAGMENT, head),
    ]
    const legs = figure.legs.map(
      (_, i): Uniforms => ({
        bones: { value: new Float32Array(16 * BONES) },
        lost: { value: 0 },
        reach_: { value: 0 },
        seed: { value: i * 0.31 },
      })
    )
    const legMeshes = legs.flatMap((own) =>
      put(this.legShape, ink.LEG_VERTEX, ink.LEG_FRAGMENT, own)
    )
    const furAmount = { value: 0 }
    const furClock = { value: 0 }
    const furBreeze: IUniform<[number, number]> = { value: [0, 0] }
    const [fur] = put(
      this.furShape,
      ink.FUR_VERTEX,
      ink.FUR_FRAGMENT,
      { amount: furAmount, clock: furClock, breeze: furBreeze },
      true
    )
    const strokes = ribbon(56)
    const grown = { value: 0 }
    const [ribbons] = put(
      strokes,
      ink.RIBBON_VERTEX,
      ink.RIBBON_FRAGMENT,
      { ropes: { value: ropes.texture }, grown },
      true
    )
    if (!(fur && ribbons)) throw new Error('nothing to paint with')
    const puppet: Puppet = {
      meshes: [...meshes, ...legMeshes, fur, ribbons],
      shared,
      body,
      head,
      legs,
      legMeshes,
      fur,
      furAmount,
      furClock,
      furBreeze,
      grown,
      strokes,
      now: null,
      before: null,
    }
    for (const mesh of puppet.meshes) mesh.visible = false
    /** Food lies over all of them, so it is painted last. */
    scene.add(this.food.mesh)
    this.puppets.set(figure, puppet)
    return puppet
  }

  /**
   * Starts all shaders at once and waits for them without holding the page.
   * Then it reads the names of their values, one shader at a time, so that no
   * part has to ask for them in the middle of a move.
   */
  async ready(tell: (share: number) => void) {
    const { renderer, scene, camera } = this
    renderer.resetState()
    renderer.compile(scene, camera)
    const programs = (renderer.info.programs ?? []) as unknown as Program[]
    const total = Math.max(1, programs.length)
    const waiting = new Set(programs)
    while (waiting.size > 0) {
      for (const program of waiting) {
        if (!program.isReady()) continue
        waiting.delete(program)
        program.getUniforms()
        program.getAttributes()
        break
      }
      tell(1 - waiting.size / total)
      await breathe()
    }
  }

  /** Takes note of where everything is, once a tick. */
  record(
    figures: readonly AnimalBody[],
    hasJumped: boolean,
    food: readonly DrawnFood[] = []
  ) {
    const { bones, ropes } = this
    this.mealBefore = this.meal
    this.meal = food
    bones.turn()
    ropes.turn()
    let rope = 0
    for (const [i, figure] of figures.entries()) {
      figure.writeBones(bones, i * 2)
      rope = figure.writeStrands(ropes, rope)
      const puppet = this.add(figure)
      const { frame, jaw, late } = figure.head
      const { ahead, up, side, at, unit } = frame
      puppet.before = puppet.now
      puppet.now = {
        head: [
          ...ahead,
          ...up,
          ...side,
          ...at,
          unit,
          jaw,
          ...late,
          figure.head.nod,
        ],
        bones: figure.legs.map(({ shape }) => shape.bones.slice()),
      }
      if (hasJumped || !puppet.before) puppet.before = puppet.now
    }
    if (hasJumped) {
      bones.hold()
      ropes.hold()
    }
  }

  /**
   * Paints between the last two ticks: at `share` 0 the one before, at 1 the
   * last one. Leaves the graphics card as if nothing had been set.
   */
  draw(figures: readonly AnimalBody[], { size, top }: PictureArea, share = 1) {
    const { renderer, target, bones, ropes, puppets } = this
    if (!target) return
    for (const [figure, { meshes }] of puppets) {
      if (figures.includes(figure)) continue
      for (const mesh of meshes) mesh.visible = false
    }
    let rope = 0
    for (const [i, figure] of figures.entries()) {
      const puppet = this.add(figure)
      const { shared } = puppet
      for (const mesh of puppet.meshes) mesh.visible = true
      ;(shared.size as IUniform).value = size
      ;(shared.top as IUniform).value = top
      ;(shared.row as IUniform).value = i * 2
      this.pose(puppet, figure, share)
      this.listStrokes(puppet.strokes, figure, rope)
      rope += figure.strandCount
    }
    this.serve(size, top, share, figures[0]?.clock ?? 0)
    if (this.only) {
      for (const { meshes } of puppets.values()) {
        for (const [i, mesh] of meshes.entries()) {
          mesh.visible &&= this.only.includes(i)
        }
      }
    }
    bones.send(figures.length * 2, share)
    ropes.send(rope, share)
    renderer.resetState()
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    renderer.clear(true, true, false)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(null)
    renderer.resetState()
  }

  private serve(
    size: PictureArea['size'],
    top: number,
    share: number,
    clock: number
  ) {
    const { meal, mealBefore, food } = this
    const { mesh, shape, look } = food
    mesh.visible = meal.length > 0
    if (!mesh.visible) return
    for (const [name, value] of Object.entries({ size, top, clock })) {
      ;(look[name] as IUniform).value = value
    }
    const spots = shape.getAttribute('morsel') as InstancedBufferAttribute
    const kinds = shape.getAttribute('kind') as InstancedBufferAttribute
    const count = Math.min(meal.length, MOST_FOOD)
    for (const [i, now] of meal.slice(0, count).entries()) {
      const was = mealBefore.find(({ seed }) => seed === now.seed) ?? now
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
    shape.instanceCount = count
  }

  private pose(puppet: Puppet, figure: AnimalBody, share: number) {
    const { now, before, body, head, legs, legMeshes } = puppet
    const { growth } = figure
    const set = (of: Uniforms, name: string, value: unknown) => {
      const uniform = of[name]
      if (uniform) uniform.value = value
    }
    set(body, 'long_', growth.length)
    set(body, 'grown', growth.coat)
    puppet.furAmount.value = growth.ridge
    puppet.furClock.value = figure.clock
    puppet.furBreeze.value = [figure.breeze.x, figure.breeze.y]
    puppet.fur.visible = growth.ridge > 0.01
    puppet.grown.value = growth.coat
    if (!(now && before)) return
    const mixed = now.head.map((v, i) => mix(before.head[i] ?? v, v, share))
    set(head, 'turn', mixed.slice(0, 9))
    set(head, 'at', mixed.slice(9, 12))
    set(head, 'unit', mixed[12])
    set(head, 'jaw', [...HINGE, (1 - (mixed[13] ?? 0)) * JAW_SHUTS])
    set(head, 'late', mixed.slice(14, 17))
    const blows = Math.min(1.4, Math.hypot(figure.breeze.x, figure.breeze.y))
    set(head, 'stir', [figure.clock, blows, 0])
    set(head, 'bend', [-(mixed[17] ?? 0) * 1.1, -(mixed[17] ?? 0) - 0.12])
    set(head, 'grow', [growth.skull, growth.antlers, growth.mane, 0])
    set(head, 'skull', growth.skull)
    set(head, 'fire', growth.eyes)
    set(head, 'mark', figure.canGrow ? growth.mark : 0)
    set(head, 'lost', figure.spine[0]?.faded ?? 0)
    for (const [i, own] of legs.entries()) {
      const isThere = (growth.legs[i]?.grown ?? 0) > 0.001
      for (const mesh of legMeshes.slice(i * 2, i * 2 + 2)) {
        mesh.visible = isThere
      }
      const to = now.bones[i]
      const from = before.bones[i]
      const into = own.bones?.value as Float32Array | undefined
      if (!(isThere && to && from && into)) continue
      for (let k = 0; k < into.length; k++) {
        into[k] = mix(from[k] ?? 0, to[k] ?? 0, share)
      }
      set(own, 'reach_', figure.halfAt(figure.seatOf(i)) * 0.35)
      const at = Math.round(figure.seatOf(i) * (SPINE_POINTS - 1))
      set(own, 'lost', figure.spine[at]?.faded ?? 0)
    }
  }

  /** Fins, tail, whiskers and loose hair, eight numbers for each stroke. */
  private listStrokes(
    strokes: InstancedBufferGeometry,
    figure: AnimalBody,
    first: number
  ) {
    const a = strokes.getAttribute('strands') as InstancedBufferAttribute
    const b = strokes.getAttribute('more') as InstancedBufferAttribute
    const { growth, seed } = figure
    const { unit } = figure.head.frame
    let count = 0
    const push = (
      from: number,
      to: number,
      lane: number,
      kind: number,
      wide: number,
      own: number,
      long: number,
      ray: number
    ) => {
      if (count >= MOST_STROKES) return
      a.setXYZW(count, from, to, lane, kind)
      b.setXYZW(count, wide, own, long, ray)
      count += 1
    }
    for (const { group, row } of figure.groups()) {
      const start = first + row
      const rays = group.plans.length
      if (group.grows === 'fins' || group.grows === 'tail') {
        const amount = group.grows === 'fins' ? growth.fins : growth.tail
        if (amount <= 0.02) continue
        for (let i = 0; i < rays - 1; i++) {
          push(start + i, start + i + 1, 0, 2, 1, seed, 1, i + 0.5)
        }
      } else if (group.grows === 'whiskers') {
        const wide = unit * mix(0.024, 0.036, growth.whiskers)
        push(start, start, 0, 1, wide, seed, 1, 0)
      } else if (growth.mane > 0.02) {
        for (let i = 0; i < rays; i++) {
          for (let k = 0; k < 3; k++) {
            const wild = chance(seed + start * 3 + i * 1.7 + k * 4.3)
            push(
              start + i,
              start + Math.min(rays - 1, i + 1),
              (k * 0.16 + wild * 0.12) * (k === 0 ? 0 : 1),
              0,
              unit *
                (k === 0 ? 0.15 : 0.07) *
                mix(0.7, 1.2, wild) *
                growth.mane,
              chance(i * 5.9 + k * 2.1 + start),
              mix(0.55, 1, chance(k * 3.9 + i)),
              0
            )
          }
        }
      }
    }
    a.needsUpdate = true
    b.needsUpdate = true
    strokes.instanceCount = count
  }

  /** The painted picture, for the shaders of the pond. */
  get picture(): Texture | null {
    const { target, renderer } = this
    if (!target) return null
    const { __webglTexture: texture } = renderer.properties.get(
      target.texture
    ) as { __webglTexture?: WebGLTexture }
    if (!texture) return null
    return { texture, width: target.width, height: target.height }
  }

  /** For the bench: shows only some parts, by their place in the list. */
  only: readonly number[] | null = null

  /** What Three.js drew in the last frame, for measuring. */
  get cost() {
    const { calls, triangles } = this.renderer.info.render
    return { calls, triangles }
  }

  drop() {
    for (const { meshes, strokes } of this.puppets.values()) {
      strokes.dispose()
      for (const { material } of meshes) {
        if (!Array.isArray(material)) material.dispose()
      }
    }
    for (const shape of [
      this.tube,
      this.headShape,
      this.legShape,
      this.furShape,
    ]) {
      shape.dispose()
    }
    this.food.shape.dispose()
    this.bones.texture.dispose()
    this.ropes.texture.dispose()
    this.target?.dispose()
    this.renderer.dispose()
  }
}

function shapeOf(
  { corners, columns }: Shape,
  names: readonly (readonly [name: string, isShare: boolean])[]
): BufferGeometry {
  const shape = new BufferGeometry()
  shape.setIndex(new BufferAttribute(corners, 1))
  for (const [i, [name, isShare]] of names.entries()) {
    const column = columns[i]
    if (!column) throw new Error(`the baked shape has no ${name}`)
    shape.setAttribute(
      name,
      new BufferAttribute(column.data, column.wide, isShare)
    )
  }
  return shape
}

function gridInto<T extends BufferGeometry>(
  shape: T,
  steps: number,
  sides: number,
  low: number
): T {
  const spots: number[] = []
  const corners: number[] = []
  for (let step = 0; step <= steps; step++) {
    for (let side = 0; side <= sides; side++) {
      spots.push(step / steps, mix(low, 1, side / sides))
      if (step < steps && side < sides) {
        const a = step * (sides + 1) + side
        const b = a + sides + 1
        corners.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
  }
  shape.setIndex(new BufferAttribute(new Uint16Array(corners), 1))
  shape.setAttribute('grid', new BufferAttribute(new Float32Array(spots), 2))
  return shape
}

const grid = (steps: number, sides: number) =>
  gridInto(new BufferGeometry(), steps, sides, 0)

function ribbon(steps: number): InstancedBufferGeometry {
  const shape = gridInto(new InstancedBufferGeometry(), steps, 1, -1)
  for (const name of ['strands', 'more']) {
    const numbers = new InstancedBufferAttribute(
      new Float32Array(MOST_STROKES * 4),
      4
    )
    numbers.setUsage(35_048)
    shape.setAttribute(name, numbers)
  }
  shape.instanceCount = 0
  return shape
}

/** A square for each piece of food. */
function morsels(): InstancedBufferGeometry {
  const shape = new InstancedBufferGeometry()
  shape.setAttribute(
    'corner',
    new BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2)
  )
  shape.setIndex([0, 1, 2, 2, 1, 3])
  for (const [name, wide] of [
    ['morsel', 3],
    ['kind', 2],
  ] as const) {
    const numbers = new InstancedBufferAttribute(
      new Float32Array(MOST_FOOD * wide),
      wide
    )
    numbers.setUsage(35_048)
    shape.setAttribute(name, numbers)
  }
  shape.instanceCount = 0
  return shape
}

/** Flames along the back, and torn strokes along both edges of the body. */
function furOf(): InstancedBufferGeometry {
  const shape = gridInto(new InstancedBufferGeometry(), 9, 1, -1)
  const roots: number[] = []
  const mores: number[] = []
  const up = Math.PI / 2
  const add = (
    share: number,
    turn: number,
    long: number,
    wide: number,
    sweep: number,
    seed: number,
    { isEdge = false, isSoft = false } = {}
  ) => {
    roots.push(share, turn, long, wide)
    mores.push(sweep, seed, isEdge ? 1 : 0, isSoft ? 1 : 0)
  }
  for (let i = 0; i < RIDGE; i++) {
    const wild = chance(i * 1.37)
    const big = i % 3 === 0 ? 1 : 0.6
    add(
      0.012 + 0.95 * ((i + wild * 0.7) / RIDGE),
      up + (chance(i * 4.7) - 0.5) * 0.7,
      big * mix(1.05, 1.6, chance(i * 2.9)),
      mix(0.16, 0.27, wild) * (0.55 + 0.45 * big),
      mix(0.56, 0.74, chance(i * 5.3)),
      chance(i * 7.7)
    )
  }
  for (let i = 0; i < EDGES; i++) {
    const wild = chance(i * 6.1 + 0.4)
    const big = i % 5 < 2 ? 1 : 0.6
    add(
      0.02 + 0.97 * ((i + wild) / EDGES),
      i % 2 ? 1 : -1,
      big * mix(0.75, 1.35, chance(i * 3.3)),
      mix(0.1, 0.2, chance(i * 9.1)) * (0.6 + 0.4 * big),
      mix(0.7, 0.86, wild),
      chance(i * 8.3),
      { isEdge: true }
    )
  }
  /** Long soft hair between the hard tufts. The wind plays with this. */
  for (let i = 0; i < LOCKS; i++) {
    const wild = chance(i * 2.7 + 0.9)
    const isEdge = i % 3 > 0
    const side = i % 3 === 1 ? 1 : -1
    add(
      0.015 + 0.93 * ((i + wild) / LOCKS),
      isEdge ? side : up + (chance(i * 3.9) - 0.5) * 0.9,
      mix(1.3, 2.3, chance(i * 6.7)) * (i % 3 === 2 ? 0.7 : 1),
      mix(0.07, 0.13, wild),
      mix(0.8, 0.94, chance(i * 4.3)),
      chance(i * 9.7),
      { isEdge, isSoft: true }
    )
  }
  shape.setAttribute(
    'root',
    new InstancedBufferAttribute(new Float32Array(roots), 4)
  )
  shape.setAttribute(
    'more',
    new InstancedBufferAttribute(new Float32Array(mores), 4)
  )
  shape.instanceCount = roots.length / 4
  return shape
}

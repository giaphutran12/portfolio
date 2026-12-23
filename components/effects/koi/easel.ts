import {
  MANE_EACH_SIDE,
  PECTORAL_RAYS,
  PELVIC_RAYS,
  TAIL_RAYS,
} from './anatomy'
import { type Figure, hingeAt, KNOTS, SAMPLES } from './figure'
import { Shader, Sheet, type Surface } from './graphics'
import { LIMBS, TOES } from './limbs'
import { chance, mix, rise } from './numbers'
import { type HeadFile, SPOT_SCALE, WAY_SIZE } from './sculpt/file'
import * as shaders from './shaders'

const RINGS = 150
const SIDES = 18
const STROKE_STEPS = 26
const BONE_ROWS = 64
const ROPE_ROWS = 320
const GAP = 2.6
const HAIRS_EACH = 6

interface Shape {
  array: WebGLVertexArrayObject
  /** Data that changes every frame, one entry per copy. */
  copies: WebGLBuffer
  corners: number
}

export interface Scene {
  size: readonly [number, number]
  /** The page pixel at the top edge of the picture. */
  top: number
  /** Page spot in the middle of the screen, where the eye is. */
  eye: readonly [number, number]
  look: number
  /** How bright the eye burns, 0 to 1. */
  fire: number
  /** Top and bottom of each cream section, four pairs, in page pixels. */
  bands: Float32Array
}

/** Draws figures. It knows about graphics cards; figures do not. */
export class Easel {
  readonly gl: WebGL2RenderingContext
  private brush: Surface
  private tubeShader: Shader
  private headShader: Shader
  private ribbonShader: Shader
  private furShader: Shader
  private tuftShader: Shader
  private bones: Sheet
  private ropes: Sheet
  private tubes: Shape
  private strokes: Shape
  private furs: Shape
  private headArrays: WebGLVertexArrayObject[] = []
  private tuftArrays: WebGLVertexArrayObject[] = []
  private headCorners = 0
  private tuftCount = 0
  private heads = new Map<Figure, { now: number[]; before: number[] }>()
  private share = 1
  tubeList: number[] = []
  strokeList: number[] = []
  furList: number[] = []

  constructor(gl: WebGL2RenderingContext, brush: Surface, head: HeadFile) {
    this.gl = gl
    this.brush = brush
    this.tubeShader = new Shader(gl, shaders.TUBE_VERTEX, shaders.TUBE_FRAGMENT)
    this.headShader = new Shader(gl, shaders.HEAD_VERTEX, shaders.HEAD_FRAGMENT)
    this.ribbonShader = new Shader(
      gl,
      shaders.RIBBON_VERTEX,
      shaders.RIBBON_FRAGMENT
    )
    this.furShader = new Shader(gl, shaders.FUR_VERTEX, shaders.RIBBON_FRAGMENT)
    this.tuftShader = new Shader(
      gl,
      shaders.TUFT_VERTEX,
      shaders.RIBBON_FRAGMENT
    )
    this.bones = new Sheet(gl, SAMPLES, BONE_ROWS)
    this.ropes = new Sheet(gl, KNOTS, ROPE_ROWS)
    this.tubes = this.makeGrid(RINGS, SIDES)
    this.strokes = this.makeGrid(STROKE_STEPS, 1)
    this.furs = this.makeGrid(8, 1)
    this.loadHead(head)
    gl.bindVertexArray(null)
  }

  /** A grid of corners, plus two groups of four numbers per copy. */
  private makeGrid(rings: number, sides: number): Shape {
    const { gl } = this
    const spots: number[] = []
    const corners: number[] = []
    const isTube = sides > 1
    for (let ring = 0; ring <= rings; ring++) {
      for (let i = 0; i <= sides; i++) {
        const share = i / sides
        spots.push(ring / rings, isTube ? share : share * 2 - 1)
        if (ring < rings && i < sides) {
          const a = ring * (sides + 1) + i
          const b = a + sides + 1
          corners.push(a, a + 1, b, a + 1, b + 1, b)
        }
      }
    }
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spots), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array(corners),
      gl.STATIC_DRAW
    )
    const copies = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, copies)
    for (const place of [1, 2]) {
      gl.enableVertexAttribArray(place)
      gl.vertexAttribPointer(place, 4, gl.FLOAT, false, 32, (place - 1) * 16)
      gl.vertexAttribDivisor(place, 1)
    }
    return { array, copies, corners: corners.length }
  }

  private loadHead(head: HeadFile) {
    const { gl } = this
    const count = head.kinds.length
    this.headCorners = head.triangles.length
    const index = gl.createBuffer()
    const last = head.stages.at(-1)
    if (!last) throw new Error('the baked head has no stages')

    const buffers = head.stages.map(({ spots, skins }) => {
      const place = new Float32Array(count * 3)
      for (let i = 0; i < place.length; i++) {
        place[i] = (spots[i] ?? 0) / SPOT_SCALE
      }
      const spotBuffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, spotBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, place, gl.STATIC_DRAW)
      const skinBuffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, skinBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, skins, gl.STATIC_DRAW)
      return { spotBuffer, skinBuffer, place }
    })
    const partBuffer = gl.createBuffer()
    const parts = new Uint8Array(count * 2)
    for (let i = 0; i < count; i++) {
      parts[i * 2] = head.kinds[i] ?? 0
      parts[i * 2 + 1] = head.onJaw[i] ?? 0
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, parts, gl.STATIC_DRAW)

    const read = (
      place: number,
      buffer: WebGLBuffer,
      size: number,
      type: number,
      isShare = false
    ) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(place)
      gl.vertexAttribPointer(place, size, type, isShare, 0, 0)
    }
    this.tuftCount = head.roots.length
    const strokeGrid = this.strokeGrid()
    for (let stage = 0; stage < buffers.length - 1; stage++) {
      const from = buffers[stage]
      const to = buffers[stage + 1]
      const end = buffers.at(-1)
      if (!(from && to && end)) continue
      const array = gl.createVertexArray()
      gl.bindVertexArray(array)
      read(0, from.spotBuffer, 3, gl.FLOAT)
      read(1, from.skinBuffer, 4, gl.BYTE, true)
      read(2, to.spotBuffer, 3, gl.FLOAT)
      read(3, to.skinBuffer, 4, gl.BYTE, true)
      read(4, partBuffer, 2, gl.UNSIGNED_BYTE)
      read(5, end.spotBuffer, 3, gl.FLOAT)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index)
      if (stage === 0) {
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, head.triangles, gl.STATIC_DRAW)
      }
      this.headArrays.push(array)
      this.tuftArrays.push(
        this.tuftArray(head, from.place, to.place, strokeGrid)
      )
    }
  }

  private strokeGrid() {
    const { gl } = this
    const spots: number[] = []
    for (let step = 0; step <= 8; step++) spots.push(step / 8, -1, step / 8, 1)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(spots), gl.STATIC_DRAW)
    return buffer
  }

  private tuftArray(
    { roots, ways }: HeadFile,
    from: Float32Array,
    to: Float32Array,
    grid: WebGLBuffer
  ) {
    const { gl } = this
    const rows = new Float32Array(roots.length * 13)
    for (const [i, root] of roots.entries()) {
      const spot = root * 3
      const way = i * WAY_SIZE
      rows.set(from.subarray(spot, spot + 3), i * 13)
      rows.set(to.subarray(spot, spot + 3), i * 13 + 3)
      rows.set(
        [
          (ways[way] ?? 0) / 127,
          (ways[way + 1] ?? 0) / 127,
          (ways[way + 2] ?? 0) / 127,
          (ways[way + 3] ?? 0) / 100,
          (ways[way + 4] ?? 0) / 1000,
          chance(i * 2.3),
          ways[way + 5] ?? 0,
        ],
        i * 13 + 6
      )
    }
    const array = gl.createVertexArray()
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, grid)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, rows, gl.STATIC_DRAW)
    let at = 0
    for (const [place, size] of [
      [1, 3],
      [2, 3],
      [3, 3],
      [4, 4],
    ] as const) {
      gl.enableVertexAttribArray(place)
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, 52, at * 4)
      gl.vertexAttribDivisor(place, 1)
      at += size
    }
    return array
  }

  /** Takes note of where everything is, once a tick. */
  record(figures: readonly Figure[], hasJumped: boolean) {
    const { bones, ropes } = this
    bones.turn()
    ropes.turn()
    let bone = 0
    let rope = 0
    for (const figure of figures) {
      figure.writeBones(bones, bone)
      figure.writeStrands(ropes, rope)
      this.recordHead(figure, hasJumped)
      bone += figure.boneRows
      rope += figure.strandCount
    }
    if (hasJumped) {
      bones.hold()
      ropes.hold()
    }
  }

  private recordHead(figure: Figure, hasJumped: boolean) {
    const { frame, jaw, late } = figure.head
    const { ahead, up, side, at, unit } = frame
    const now = [...ahead, ...up, ...side, ...at, unit, jaw, ...late]
    const last = this.heads.get(figure)
    this.heads.set(figure, {
      now,
      before: last && !hasJumped ? last.now : now,
    })
  }

  /**
   * Draws into whatever frame is bound, between the last two ticks: at
   * `share` 0 the one before, at 1 the last one. Needs a depth buffer.
   */
  draw(figures: readonly Figure[], scene: Scene, share = 1) {
    const { gl, bones, ropes, brush } = this
    this.tubeList = []
    this.strokeList = []
    this.furList = []
    let bone = 0
    let rope = 0
    for (const figure of figures) {
      this.listTubes(figure, bone)
      this.listStrokes(figure, rope)
      bone += figure.boneRows
      rope += figure.strandCount
    }
    bones.send(bone, share)
    ropes.send(rope, share)
    this.share = share

    const { size, top, look, bands, eye } = scene
    const view = { size, top, look, bands, eye, brush }
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LEQUAL)
    gl.depthMask(true)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

    for (const swell of [GAP, 0]) {
      this.tubeShader.use({ ...view, bones, swell })
      this.drawCopies(this.tubes, this.tubeList)
      for (const figure of figures) this.drawHead(figure, scene, swell)
    }
    gl.depthMask(false)
    this.furShader.use({ ...view, bones })
    this.drawCopies(this.furs, this.furList)
    this.ribbonShader.use({ ...view, ropes })
    this.drawCopies(this.strokes, this.strokeList)
    for (const figure of figures) this.drawTufts(figure, scene)
    gl.depthMask(true)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }

  private drawCopies({ array, copies, corners }: Shape, list: number[]) {
    const { gl } = this
    if (list.length === 0) return
    gl.bindVertexArray(array)
    gl.bindBuffer(gl.ARRAY_BUFFER, copies)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW)
    gl.drawElementsInstanced(
      gl.TRIANGLES,
      corners,
      gl.UNSIGNED_SHORT,
      0,
      list.length / 8
    )
  }

  private headValues(figure: Figure, scene: Scene) {
    const { dragon, seed, canGrow } = figure
    const { skull } = figure.head
    const noted = this.heads.get(figure)
    const mixed = noted
      ? noted.now.map((v, i) => mix(noted.before[i] ?? v, v, this.share))
      : []
    const at = mixed.slice(9, 12)
    const jaw = mixed[13] ?? 0
    const [hx, hy] = hingeAt(skull)
    const place = skull * this.headArrays.length
    const stage = Math.min(this.headArrays.length - 1, Math.floor(place))
    return {
      stage,
      values: {
        size: scene.size,
        top: scene.top,
        look: scene.look,
        bands: scene.bands,
        brush: this.brush,
        stage: place - stage,
        eye: scene.eye,
        turn: mixed.slice(0, 9),
        at,
        unit: mixed[12] ?? 1,
        jaw: [hx, hy, jaw * mix(0.4, 1, skull)],
        late: mixed.slice(14, 17),
        dragon,
        seed,
        over: at[2] ?? 0,
        above: at[2] ?? 0,
        fire: canGrow ? scene.fire * rise(0.3, 0.9, dragon) : 0,
        mark: canGrow ? 1 - rise(0.14, 0.42, dragon) : 0,
      },
    }
  }

  private drawHead(figure: Figure, scene: Scene, swell: number) {
    const { gl } = this
    const { stage, values } = this.headValues(figure, scene)
    const array = this.headArrays[stage]
    if (!array || figure.eaten > 0) return
    this.headShader.use({ ...values, swell })
    gl.bindVertexArray(array)
    gl.drawElements(gl.TRIANGLES, this.headCorners, gl.UNSIGNED_SHORT, 0)
  }

  private drawTufts(figure: Figure, scene: Scene) {
    const { gl } = this
    const amount = rise(0.35, 0.9, figure.dragon)
    if (amount < 0.02 || figure.eaten > 0) return
    const { stage, values } = this.headValues(figure, scene)
    const array = this.tuftArrays[stage]
    if (!array) return
    this.tuftShader.use({ ...values, amount })
    gl.bindVertexArray(array)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 18, this.tuftCount)
  }

  private listTubes(
    { seed, dragon, growth, length, unit, glint }: Figure,
    first: number
  ) {
    const { tubeList } = this
    const patches = chance(seed * 3.1)
    tubeList.push(first, 0, seed, dragon, length, unit, glint, patches)
    this.listFur(first, { seed, ridge: growth.ridge, unit, legs: growth.legs })
    if (growth.legs <= 0) return
    let row = first + 2
    for (const [i] of LIMBS.entries()) {
      const grown = unit * growth.legs
      tubeList.push(row, 1, seed + i, dragon, grown * 2.2, grown, 0, 0)
      this.listElbow(row, i, grown)
      row += 2
      for (const [k] of TOES.entries()) {
        tubeList.push(row, 2, seed + i + k * 0.3, dragon, grown, grown, 0, 0)
        row += 2
      }
    }
  }

  /** A mane along the whole back, and a ragged belly. */
  private listFur(
    row: number,
    {
      seed,
      ridge,
      unit,
      legs,
    }: { seed: number; ridge: number; unit: number; legs: number }
  ) {
    if (ridge <= 0.02) return
    const { furList } = this
    const count = 150
    for (let i = 0; i < count; i++) {
      const wild = chance(seed + i * 1.37)
      const share = 0.02 + 0.975 * ((i + wild) / count)
      const shape =
        Math.sin(Math.min(1, 0.35 + share * 0.9) * Math.PI) * 0.6 + 0.4
      const long = (0.42 + 0.5 * chance(seed + i * 2.9)) * mix(1, 0.62, share)
      furList.push(
        row,
        share,
        TURN_UP + (chance(i * 4.7) - 0.5) * 0.5,
        long * shape * unit * ridge,
        unit * 0.05 * (0.6 + 0.8 * wild),
        0.52 + 0.3 * chance(i * 5.3),
        chance(i * 7.7),
        0
      )
    }
    for (let i = 0; i < 46; i++) {
      const wild = chance(seed + i * 6.1)
      furList.push(
        row,
        0.12 + 0.8 * ((i + wild) / 46),
        -TURN_UP + (chance(i * 3.3) - 0.5) * 1.5,
        (0.16 + 0.2 * wild) * unit * legs,
        unit * 0.03,
        0.72,
        chance(i * 9.1),
        0
      )
    }
    for (let i = 0; i < 26; i++) {
      furList.push(
        row,
        0.9 + 0.099 * chance(i * 1.9 + seed),
        chance(i * 5.7) * Math.PI * 2,
        (0.7 + 0.9 * chance(i * 2.1)) * unit * legs,
        unit * 0.055,
        0.86,
        chance(i * 8.3),
        0
      )
    }
  }

  private listElbow(row: number, limb: number, grown: number) {
    for (let i = 0; i < 13; i++) {
      const wild = chance(limb * 13 + i * 1.9)
      this.furList.push(
        row,
        0.36 + 0.2 * wild,
        Math.PI * (0.5 + (chance(i * 3.7 + limb) - 0.5) * 1.3),
        (0.5 + 0.75 * chance(i * 5.1 + limb)) * grown,
        grown * 0.05,
        0.2 + 0.3 * wild,
        chance(i * 6.7),
        0
      )
    }
  }

  private listStrokes(figure: Figure, first: number) {
    const { strokeList } = this
    const { growth, unit, seed } = figure
    const fin = (row: number, rays: number) => {
      for (let i = 0; i < rays - 1; i++) {
        strokeList.push(row + i, row + i + 1, 0, 2, 1, seed, 1, i + 0.5)
      }
    }
    for (const { group, row } of figure.groups()) {
      const start = first + row
      const count = group.plans.length
      if (figure.eaten > 0 && group.place !== 'tail') continue
      if (group.place === 'tail' && (figure.line.at(-1)?.lost ?? 0) > 0.6)
        continue
      if (group.grows === 'fins' && growth.fins > 0.02) fin(start, count)
      else if (group.grows === 'tail' && growth.tail > 0.02) {
        fin(start, count)
      } else if (group.grows === 'whiskers') {
        const wide = unit * mix(0.022, 0.038, growth.whiskers)
        strokeList.push(start, start, 0, 1, wide, seed, 1, 0)
      } else if (group.grows === 'mane' && growth.mane > 0.02) {
        this.listHair(start, count, { unit, seed, mane: growth.mane })
      }
    }
  }

  /** Several painted hairs between each two simulated ones. */
  private listHair(
    start: number,
    count: number,
    { unit, seed, mane }: { unit: number; seed: number; mane: number }
  ) {
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < HAIRS_EACH; k++) {
        const wild = chance(seed + start * 3 + i * 1.7 + k * 4.3)
        this.strokeList.push(
          start + i,
          start + Math.min(count - 1, i + 1),
          (k + wild * 0.8) / HAIRS_EACH,
          0,
          unit * mix(0.032, 0.085, wild) * (0.4 + 0.6 * mane),
          chance(i * 5.9 + k * 2.1 + start),
          mix(0.55, 1, chance(k * 3.9 + i)),
          0
        )
      }
    }
  }

  drop() {
    this.bones.drop()
    this.ropes.drop()
  }
}

const TURN_UP = Math.PI / 2

export const RAYS = { MANE_EACH_SIDE, PECTORAL_RAYS, PELVIC_RAYS, TAIL_RAYS }

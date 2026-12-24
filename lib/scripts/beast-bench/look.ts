import { AnimalBody } from '@/components/effects/koi/body/animal-body'
import { DRAGON } from '@/components/effects/koi/body/growth'
import { Painter } from '@/components/effects/koi/drawing/animal-painter'
import { makeBrush, SCREEN } from '@/components/effects/koi/drawing/brush'
import { Shader, type Texture } from '@/components/effects/koi/drawing/graphics'
import { unpackShape } from '@/components/effects/koi/drawing/packed-shapes'
import {
  FallScene,
  makeDragonRig,
} from '@/components/effects/koi/falling/fall-scene'

/** Draws the animal alone, at any place in its story, for looking at it. */
const canvas = document.querySelector('canvas')
const gl = canvas?.getContext('webgl2', {
  preserveDrawingBuffer: true,
  alpha: false,
  antialias: false,
})
if (!(canvas && gl)) throw new Error('no webgl2')
gl.getExtension('EXT_color_buffer_float')

const INK = `
in vec2 uv;
uniform sampler2D ink;
out vec4 color;
void main() {
  vec4 s = texture(ink, uv);
  float tone = s.a > 0.004 ? s.r / s.a : 0.0, red = s.a > 0.004 ? s.g / s.a : 0.0;
  tone = smoothstep(0.22, 0.72, tone);
  vec3 paint = mix(mix(vec3(0.039, 0.039, 0.031), vec3(0.965, 0.945, 0.902), tone), vec3(0.86, 0.13, 0.08), red);
  color = vec4(mix(vec3(0.039, 0.039, 0.031), paint, s.a), 1.0);
}`

interface Ask {
  at: number
  width: number
  height: number
  /** Seconds it lives before the picture. */
  run?: number
  /** Look from close by: middle on the sheet, and zoom. */
  x?: number
  y?: number
  zoom?: number
  yaw?: number
  nod?: number
  size?: number
  /** Flying over the page instead: how its head is turned, in radians. */
  air?: {
    roll: number
    yaw: number
    nod: number
    heading?: number
    jaw?: number
  }
}

let painter: Painter | null = null
const lay = new Shader(gl, SCREEN, INK)
const { fallPath, seats, legs } = makeDragonRig()
const figure = new AnimalBody(3.4, 1.12, { legs, seats })
const scene = new FallScene(fallPath, figure)

type Air = NonNullable<Ask['air']>

function layInFlight(
  { roll, heading = Math.PI }: Air,
  width: number,
  height: number
) {
  const { spine, unit, length } = figure
  const way = { x: Math.cos(heading), y: Math.sin(heading) }
  for (const [i, spot] of spine.entries()) {
    const far = (i / (spine.length - 1)) * length * 0.7
    const back = unit * 0.4 + far
    const bend = Math.sin(far / (unit * 5)) * unit * 1.2
    Object.assign(spot, {
      x: width / 2 - way.x * back - way.y * bend,
      y: height / 2 - way.y * back + way.x * bend,
      z: 0,
      roll,
      perspective: 1,
      faded: 0,
    })
  }
}

function fly(air: Air, width: number, height: number) {
  const { yaw, nod, heading = Math.PI, jaw = 0.5 } = air
  figure.growth = { ...DRAGON }
  figure.scale = width / 700
  layInFlight(air, width, height)
  figure.settle()
  const move = { heading, lift: 0, jaw, spread: 0.4, steer: 0, pace: 0.5 }
  for (let i = 0; i < 40; i++) {
    figure.follow(1 / 60, { ...move, rush: 0.4, look: { yaw, nod } })
  }
}

function aim({ at, x = 0, y = 0, zoom, yaw, nod = 0, size = 1.04 }: Ask) {
  scene.shotAt = zoom ? () => ({ x, y, zoom }) : FallScene.prototype.shotAt
  scene.shot = scene.shotAt(at)
  scene.held = yaw === undefined ? null : { yaw, nod, size }
}

function live(at: number, seconds: number) {
  figure.settle()
  for (let time = 0; time < seconds; time += 1 / 60) {
    scene.pose(at, 1 / 60, { top: 0 })
  }
  scene.pose(at, 0, { top: 0 })
}

function layOnPaper(ink: Texture, width: number, height: number) {
  if (!gl) return
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.viewport(0, 0, width, height)
  gl.disable(gl.BLEND)
  lay.use({ ink })
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}

const open = async (bytes: number[]) =>
  unpackShape(
    await new Response(
      new Blob([new Uint8Array(bytes)])
        .stream()
        .pipeThrough(new DecompressionStream('gzip'))
    ).arrayBuffer()
  )

Object.assign(window, {
  load: async (head: number[], leg: number[]) => {
    painter = new Painter(gl, makeBrush(gl).texture, {
      head: await open(head),
      leg: await open(leg),
    })
    painter.add(figure)
    await painter.ready(() => undefined)
  },
  show: (ask: Ask) => {
    if (!painter) return 'not loaded'
    const { at, width, height, run = 0.8, air } = ask
    Object.assign(canvas, { width, height })
    scene.planCamera(width, height)
    aim(ask)
    live(at, run)
    if (air) fly(air, width, height)
    painter.resize(width, height, 4)
    painter.record([figure], true, [])
    painter.draw([figure], { size: [width, height], top: 0 }, 1)
    if (!painter.picture) return 'no picture'
    layOnPaper(painter.picture, width, height)
    return gl.getError()
  },
})

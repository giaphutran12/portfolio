import { AnimalBody } from '@/components/effects/koi/body/animal-body'
import { DRAGON } from '@/components/effects/koi/body/growth'
import { Painter } from '@/components/effects/koi/drawing/animal-painter'
import { makeBrush, SCREEN } from '@/components/effects/koi/drawing/brush'
import { Shader } from '@/components/effects/koi/drawing/graphics'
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
  only?: number[]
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

/** The finished dragon in flight, its head in the middle of the picture. */
function fly(air: NonNullable<Ask['air']>, width: number, height: number) {
  const { roll, yaw, nod, heading = Math.PI, jaw = 0.5 } = air
  figure.growth = { ...DRAGON }
  figure.scale = width / 700
  const way = { x: Math.cos(heading), y: Math.sin(heading) }
  const start = {
    x: width / 2 - way.x * figure.unit * 0.4,
    y: height / 2 - way.y * figure.unit * 0.4,
  }
  for (const [i, spot] of figure.spine.entries()) {
    const far = (i / (figure.spine.length - 1)) * figure.length * 0.7
    const bend = Math.sin(far / (figure.unit * 5)) * figure.unit * 1.2
    Object.assign(spot, {
      x: start.x - way.x * far - way.y * bend,
      y: start.y - way.y * far + way.x * bend,
      z: 0,
      roll,
      perspective: 1,
      faded: 0,
    })
  }
  figure.settle()
  for (let i = 0; i < 40; i++) {
    figure.follow(1 / 60, {
      heading,
      lift: 0,
      jaw,
      spread: 0.4,
      steer: 0,
      pace: 0.5,
      rush: 0.4,
      look: { yaw, nod },
    })
  }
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
  show: ({
    at,
    width,
    height,
    run = 0.8,
    x,
    y,
    zoom,
    yaw,
    nod,
    size,
    only,
    air,
  }: Ask) => {
    if (!painter) return 'not loaded'
    canvas.width = width
    canvas.height = height
    scene.planCamera(width, height)
    if (zoom) scene.shotAt = () => ({ x: x ?? 0, y: y ?? 0, zoom })
    else scene.shotAt = FallScene.prototype.shotAt
    scene.shot = scene.shotAt(at)
    scene.held =
      yaw === undefined ? null : { yaw, nod: nod ?? 0, size: size ?? 1.04 }
    figure.settle()
    for (let time = 0; time < run; time += 1 / 60) {
      scene.pose(at, 1 / 60, { top: 0 })
    }
    scene.pose(at, 0, { top: 0 })
    if (air) fly(air, width, height)
    painter.only = only ?? null
    painter.resize(width, height, 4)
    painter.record([figure], true)
    painter.draw([figure], { size: [width, height], top: 0 })
    const { picture } = painter
    if (!picture) return 'no picture'
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    lay.use({ ink: picture })
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return gl.getError()
  },
})

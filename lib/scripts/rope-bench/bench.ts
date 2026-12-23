import { makeBrush } from '@/components/effects/koi/brush'
import { climbAt } from '@/components/effects/koi/gorge'
import { Studio } from '@/components/effects/koi/graphics'
import { mix } from '@/components/effects/koi/numbers'
import { Dragon } from '@/components/effects/koi/rope/dragon'
import { RopePainter } from '@/components/effects/koi/rope/painter'
import { Scene } from '@/components/effects/koi/rope/stage'
import { POSED } from '@/components/effects/koi/rope/story'

/** Draws the creature alone, at any place in its story, for looking at it. */
const canvas = document.querySelector('canvas')
const gl = canvas?.getContext('webgl2', {
  preserveDrawingBuffer: true,
  alpha: false,
  antialias: false,
})
if (!(canvas && gl)) throw new Error('no webgl2')
gl.getExtension('EXT_color_buffer_float')
const painter = new RopePainter(gl, makeBrush(gl))

interface Ask {
  /** Place in the story, 0 to 1. The finished pose if left out. */
  at?: number
  width: number
  height: number
  /** Look here instead of where the story looks. */
  x?: number
  y?: number
  zoom?: number
  /** Look at this leg from close by. */
  leg?: number
  /** Seconds the scene runs before the picture. */
  run?: number
}

function show({
  at = (POSED[0] + POSED[1]) / 2,
  width,
  height,
  x,
  y,
  zoom,
  leg,
  run = 0,
}: Ask) {
  if (!(canvas && gl)) return
  canvas.width = width
  canvas.height = height
  const scene = new Scene(new Dragon())
  const lip = height * 0.25
  const foot = height * 0.92
  const half =
    width < 800 ? width * 0.47 : Math.max(300, Math.min(500, width * 0.28))
  scene.lay({
    width,
    height,
    lip,
    foot,
    climbX: (at) =>
      mix(
        width / 2 - half,
        width / 2 + half,
        climbAt((at - lip) / (foot - lip))
      ),
  })
  for (let time = 0; time < run; time += 1 / 60) scene.pose(at, 1 / 60)
  scene.pose(at, 0)
  const near = leg === undefined ? null : scene.dragon.shapes[leg]
  if (near) {
    const spots = [
      near.hip,
      near.knee,
      near.ankle,
      near.palm,
      ...near.toes.map(({ tip }) => tip),
    ]
    const xs = spots.map(([a]) => a)
    const ys = spots.map(([, b]) => b)
    x = (Math.min(...xs) + Math.max(...xs)) / 2
    y = (Math.min(...ys) + Math.max(...ys)) / 2
    const wide = Math.max(Math.max(...xs) - Math.min(...xs), 120)
    const high = Math.max(Math.max(...ys) - Math.min(...ys), 120)
    zoom = Math.min(width / (wide * 1.7), height / (high * 1.7))
  }
  const studio = new Studio(gl, width, height, 4)
  studio.open()
  painter.draw(scene.dragon.drawn(), {
    size: [width, height],
    camera: {
      x: x ?? scene.camera.x,
      y: y ?? scene.camera.y,
      zoom: zoom ?? scene.camera.zoom,
    },
    flash: scene.flash,
  })
  studio.close()
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, studio.picture.frame)
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
  gl.blitFramebuffer(
    0,
    0,
    width,
    height,
    0,
    0,
    width,
    height,
    gl.COLOR_BUFFER_BIT,
    gl.NEAREST
  )
  studio.drop()
  return gl.getError()
}
Object.assign(window, { show })

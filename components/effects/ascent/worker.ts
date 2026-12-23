import { Motion } from './motion'
import { scene } from './scene'

export type Frame = {
  type: 'frame'
  now: number
  w: number
  h: number
  x: number
  y: number
  p: number
  still: boolean
}
export type WorkerMessage =
  | Frame
  | { type: 'init'; surface: OffscreenCanvas; small: boolean }

function start(canvas: OffscreenCanvas, small: boolean) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    powerPreference: 'high-performance',
    antialias: false,
    depth: false,
    stencil: false,
  })
  if (!gl) throw new Error('Ascent needs WebGL 2')
  let movie = scene(gl, small)
  const motion = new Motion()
  const pose = new Motion()
  let last = 0
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    movie = scene(gl, small)
    last = 0
    self.postMessage('restore')
  })
  return ({ w, h, x, y, p, still, now }: Frame) => {
    if (gl.isContextLost()) return
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const dt = last && now - last < 500 ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    if (!still) motion.update(p, dt, x, y)
    const state = still ? pose : motion
    movie.frame(p, state.time, state)
    self.postMessage('painted')
  }
}
let paint: ReturnType<typeof start>
self.addEventListener('message', ({ data }: MessageEvent<WorkerMessage>) => {
  if (data.type === 'init') {
    paint = start(data.surface, data.small)
    self.postMessage('ready')
  } else paint(data)
})

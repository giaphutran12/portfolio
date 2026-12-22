import { type FieldSize, GoldField } from './field'

export type LinesMessage =
  | { type: 'start'; canvas: OffscreenCanvas }
  | { type: 'resize'; size: FieldSize }
  | { type: 'point'; x: number; y: number }
  | { type: 'flow'; isFlowing: boolean }

const FRAME_GAP = 28

// Thin lines are cheap to draw on the CPU. Asking for a GPU canvas instead made
// the whole page wait on machines with a slow or missing graphics chip.
const SOFTWARE_DRAWING = { willReadFrequently: true } as const

let field: GoldField | null = null
let frame = 0
let drawnAt = 0

function tick(now: number) {
  if (now - drawnAt >= FRAME_GAP) {
    drawnAt = now
    field?.step(now)
  }
  frame = requestAnimationFrame(tick)
}

function setFlowing(isFlowing: boolean) {
  if (isFlowing && frame === 0) {
    field?.resume(performance.now())
    frame = requestAnimationFrame(tick)
  } else if (!isFlowing) {
    cancelAnimationFrame(frame)
    frame = 0
  }
}

self.addEventListener('message', ({ data }: MessageEvent<LinesMessage>) => {
  if (data.type === 'start') {
    const context = data.canvas.getContext('2d', SOFTWARE_DRAWING)
    if (context) field = new GoldField(context)
  } else if (data.type === 'resize') field?.resize(data.size)
  else if (data.type === 'point') field?.point(data.x, data.y)
  else setFlowing(data.isFlowing)
})

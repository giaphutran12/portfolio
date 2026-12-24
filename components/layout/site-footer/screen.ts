import { KEEPS_STILL } from '@/lib/climb-start'

/** Below this width the drawings stand tall, as in scene.module.css. */
const WIDE = '(width >= 600px)'

export type Shape = 'wide' | 'tall'

export const shapeNow = (): Shape =>
  window.matchMedia(WIDE).matches ? 'wide' : 'tall'

export const prefersStillness = () => window.matchMedia(KEEPS_STILL).matches

const WIDE = '(width >= 600px)'

export type Shape = 'wide' | 'tall'

export const shapeNow = (): Shape =>
  window.matchMedia(WIDE).matches ? 'wide' : 'tall'

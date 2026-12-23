import type { Body } from './wireframe'

export interface FieldSize {
  width: number
  height: number
  ratio: number
}

/** Where a fish is, and how far it moved since the last message. */
export interface SwimmerSpot {
  x: number
  y: number
  vx: number
  vy: number
}

export type FieldMessage =
  | {
      type: 'start'
      canvas: OffscreenCanvas
      canForce: boolean
      small: boolean
    }
  | { type: 'resize'; size: FieldSize }
  | { type: 'point'; x: number; y: number }
  | { type: 'leave' }
  | { type: 'scroll'; by: number }
  | { type: 'bodies'; bodies: readonly Body[] }
  | { type: 'swimmers'; swimmers: readonly SwimmerSpot[] }
  /** `leaving` is 0 at the top of the page, 1 a screen further down. */
  | { type: 'mood'; leaving: number; isVisible: boolean }

export type FieldReport = { type: 'renderer'; name: string }

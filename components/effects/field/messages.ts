import type { Body } from './wireframe'

export interface FieldSize {
  width: number
  height: number
  ratio: number
  /** Height of the navigation bar. The ink stays away from it. */
  bar: number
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
  /** Every place the pointer was since the last message: x, y, x, y. */
  | { type: 'trace'; places: readonly number[] }
  /** A tap or click. */
  | { type: 'drop'; x: number; y: number }
  | { type: 'leave' }
  | { type: 'scroll'; by: number }
  | { type: 'bodies'; bodies: readonly Body[] }
  | { type: 'swimmers'; swimmers: readonly SwimmerSpot[] }
  /** `leaving` is 0 at the top of the page, 1 a screen further down. */
  | { type: 'mood'; leaving: number; isVisible: boolean }

export type FieldReport = { type: 'renderer'; name: string }

import type { Body } from './wireframe'

export interface FieldSize {
  width: number
  height: number
  ratio: number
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
  | { type: 'mood'; lively: number; isVisible: boolean }

export type FieldReport = { type: 'renderer'; name: string }

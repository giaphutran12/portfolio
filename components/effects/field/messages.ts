import type { FieldOptions } from './field'

export interface FieldSize {
  width: number
  height: number
  ratio: number
  bar: number
}

export interface SwimmerSpot {
  x: number
  y: number
  vx: number
  vy: number
}

export type StartMessage = {
  type: 'start'
  canvas: OffscreenCanvas
} & Omit<FieldOptions, 'seed'>

export type FieldMessage =
  | StartMessage
  | { type: 'resize'; size: FieldSize }
  | { type: 'trace'; places: readonly number[] }
  | { type: 'drop'; x: number; y: number }
  | { type: 'leave' }
  | { type: 'scroll'; by: number }
  | { type: 'swimmers'; swimmers: readonly SwimmerSpot[] }
  | { type: 'mood'; leaving: number; isVisible: boolean }

export type FieldReport = { type: 'renderer'; name: string }

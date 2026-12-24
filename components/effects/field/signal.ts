import type { SwimmerSpot } from './messages'

export const SWIMMERS_EVENT = 'field:swimmers'

declare global {
  interface WindowEventMap {
    [SWIMMERS_EVENT]: CustomEvent<readonly SwimmerSpot[]>
  }
}

let graphics: 'unknown' | 'real' | 'none' = 'unknown'
const listeners = new Set<() => void>()

export function announce(value: boolean) {
  graphics = value ? 'real' : 'none'
  for (const listener of listeners) listener()
}

export function onGraphics(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function getGraphics() {
  return graphics === 'real'
}

export function knowsGraphics() {
  return graphics !== 'unknown'
}

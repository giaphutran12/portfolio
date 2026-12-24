import { type EasingName, easings } from './easings'
import { clamp, mapRange } from './math'

export { type EasingName, easings } from './easings'
export { clamp, lerp, mapRange, modulo, truncate } from './math'
export { batch, measure, mutate } from './raf'
export { desktopVH, desktopVW, mobileVH, mobileVW } from './viewport'

export function stagger(
  index: number,
  total: number,
  progress: number,
  staggerAmount: number
): number {
  const start = index * staggerAmount
  const end = 1 - (total - index) * staggerAmount
  return clamp(0, mapRange(start, end, progress, 0, 1), 1)
}

export function ease(progress: number, easeName: EasingName): number {
  return easings[easeName](progress)
}

export interface FromToOptions {
  ease?: EasingName
  stagger?: number
  render?: (
    element: HTMLElement | number | Element,
    values: Record<string, number>
  ) => void
}

type AnimatedValue = number | ((index: number) => number)

export type FromToValue = number | Record<string, AnimatedValue>

const valueAt = (source: FromToValue, key: string, index: number) => {
  const value = typeof source === 'object' ? source[key] : source
  return (typeof value === 'function' ? value(index) : value) ?? 0
}

export function fromTo(
  entries:
    | number
    | (number | HTMLElement | null | Element | undefined)[]
    | HTMLElement
    | Element
    | null
    | undefined,
  from: FromToValue = 0,
  to: FromToValue = 1,
  progress = 0,
  options: FromToOptions = {}
): void {
  if (!entries) return

  const { stagger: gap = 0, ease: easeName = 'linear', render } = options
  const keys = typeof from === 'object' ? Object.keys(from) : ['value']
  const elements = Array.isArray(entries) ? entries : [entries]

  for (const [index, element] of elements.entries()) {
    const eased = ease(stagger(index, elements.length, progress, gap), easeName)
    const values = Object.fromEntries(
      keys.map((key) => [
        key,
        mapRange(
          0,
          1,
          eased,
          valueAt(from, key, index),
          valueAt(to, key, index)
        ),
      ])
    )
    if (render && element) render(element, values)
  }
}

export function spring(
  current: number,
  target: number,
  velocity: number,
  stiffness = 200,
  damping = 20,
  deltaTime = 1 / 60
): { value: number; velocity: number } {
  const displacement = current - target
  const springForce = -stiffness * displacement
  const dampingForce = -damping * velocity
  const acceleration = springForce + dampingForce

  const newVelocity = velocity + acceleration * deltaTime
  const newValue = current + newVelocity * deltaTime

  return { value: newValue, velocity: newVelocity }
}

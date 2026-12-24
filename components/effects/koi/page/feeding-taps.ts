const NO_FOOD =
  'a, button, input, textarea, select, summary, video, label, footer, [role="dialog"], [role="button"], [data-no-food]'
const TAP = { mostPx: 8, mostMs: 450 } as const

interface Press {
  x: number
  y: number
  atMs: number
}

const isControl = (target: EventTarget | null) =>
  target instanceof Element && target.closest(NO_FOOD) !== null

const isSelecting = () => window.getSelection()?.isCollapsed === false

const wasQuickAndStill = (press: Press, { clientX, clientY }: PointerEvent) =>
  Math.hypot(clientX - press.x, clientY - press.y) <= TAP.mostPx &&
  performance.now() - press.atMs <= TAP.mostMs

/** A click or tap feeds, unless it was a drag, a long press or on a control. */
export function listenForFood(
  feed: (x: number, y: number) => void,
  how: { passive: true; signal: AbortSignal }
) {
  let press: Press | null = null
  const begin = (event: PointerEvent) => {
    const { clientX: x, clientY: y, isPrimary, button, target } = event
    const isTap = isPrimary && button === 0 && !isControl(target)
    press = isTap ? { x, y, atMs: performance.now() } : null
  }
  const end = (event: PointerEvent) => {
    const isFood = press && wasQuickAndStill(press, event) && !isSelecting()
    press = null
    if (isFood) feed(event.clientX, event.clientY)
  }
  const forget = () => {
    press = null
  }
  window.addEventListener('pointerdown', begin, how)
  window.addEventListener('pointerup', end, how)
  window.addEventListener('pointercancel', forget, how)
}

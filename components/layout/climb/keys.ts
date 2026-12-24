const ARROW = 60
const PAGE = 0.86

export interface Press {
  key: string
  shiftKey: boolean
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
}

function isShortcut({ key, shiftKey, metaKey, ctrlKey, altKey }: Press) {
  const isArrow = key === 'ArrowDown' || key === 'ArrowUp'
  if (shiftKey && key !== ' ') return true
  return ctrlKey || ((metaKey || altKey) && !isArrow)
}

function arrowStride({ metaKey, altKey }: Press, page: number): number {
  if (metaKey) return Number.POSITIVE_INFINITY
  return altKey ? page : ARROW
}

export function strideOf(press: Press, seen: number): number | null {
  if (isShortcut(press)) return null
  const page = seen * PAGE
  const arrow = arrowStride(press, page)
  const strides = new Map([
    ['ArrowDown', arrow],
    ['ArrowUp', -arrow],
    ['PageDown', page],
    ['PageUp', -page],
    [' ', press.shiftKey ? -page : page],
    ['End', Number.POSITIVE_INFINITY],
    ['Home', Number.NEGATIVE_INFINITY],
  ])
  return strides.get(press.key) ?? null
}

const TYPING =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"]'
const PRESSING = 'button, summary, video, audio, [role="button"]'

export function belongsTo(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest(TYPING)) return true
  return key === ' ' && target.closest(PRESSING) !== null
}

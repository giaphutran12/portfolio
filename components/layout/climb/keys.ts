/** Pixels for one press of an arrow, as browsers do it. */
const ARROW = 60
/** A page of text overlaps the last one a little. */
const PAGE = 0.86

export interface Press {
  key: string
  shiftKey: boolean
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
}

/**
 * How far a key takes the reader: along the story for more than 0, back for
 * less, and all the way for infinity. Null for keys that do not move the page.
 */
export function strideOf(press: Press, seen: number): number | null {
  const { key, shiftKey, metaKey, ctrlKey, altKey } = press
  if (ctrlKey) return null
  const isArrow = key === 'ArrowDown' || key === 'ArrowUp'
  if ((metaKey || altKey) && !isArrow) return null
  if (shiftKey && key !== ' ') return null
  const page = seen * PAGE
  const arrow = altKey ? page : ARROW
  switch (key) {
    case 'ArrowDown':
      return metaKey ? Number.POSITIVE_INFINITY : arrow
    case 'ArrowUp':
      return metaKey ? Number.NEGATIVE_INFINITY : -arrow
    case 'PageDown':
      return page
    case 'PageUp':
      return -page
    case ' ':
      return shiftKey ? -page : page
    case 'End':
      return Number.POSITIVE_INFINITY
    case 'Home':
      return Number.NEGATIVE_INFINITY
    default:
      return null
  }
}

const TYPING =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="dialog"]'
const PRESSING = 'button, summary, video, audio, [role="button"]'

/** Some keys belong to what has the focus, such as Space to a button. */
export function belongsTo(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest(TYPING)) return true
  return key === ' ' && target.closest(PRESSING) !== null
}

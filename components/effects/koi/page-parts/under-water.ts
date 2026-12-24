/** Something of the page that the pond can draw itself, bent. */
export interface Drawn {
  element: HTMLElement
  isUnder: boolean
  /** The attribute that hides the real one. */
  mark: string
}

/** Hides the real one while the pond draws it, and shows it again after. */
export function putUnder(drawn: Drawn, isUnder: boolean) {
  if (drawn.isUnder === isUnder) return
  drawn.isUnder = isUnder
  drawn.element.toggleAttribute(drawn.mark, isUnder)
}

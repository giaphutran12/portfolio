export interface Drawn {
  element: HTMLElement
  isUnder: boolean
  mark: string
}

export function putUnder(drawn: Drawn, isUnder: boolean) {
  if (drawn.isUnder === isUnder) return
  drawn.isUnder = isUnder
  drawn.element.toggleAttribute(drawn.mark, isUnder)
}

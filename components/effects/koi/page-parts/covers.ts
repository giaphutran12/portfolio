import type { Box } from '@/components/effects/koi/shared/box'

export class Covers {
  private found: HTMLElement[] = []
  private boxes: { lid: HTMLElement; bottom: number; top: number }[] = []

  find(root: ParentNode) {
    this.found = Array.from(
      root.querySelectorAll<HTMLElement>('h2, h3')
    ).filter((headline) => getComputedStyle(headline).position === 'sticky')
  }

  look(windowHeight: number) {
    this.boxes = this.found
      .map((lid) => {
        const { top, bottom } = lid.getBoundingClientRect()
        return { lid, top, bottom }
      })
      .filter(({ top, bottom }) => bottom > 0 && top < windowHeight)
  }

  hides(element: HTMLElement, { top, height }: Pick<Box, 'top' | 'height'>) {
    return this.boxes.some(
      ({ lid, ...box }) =>
        top < box.bottom &&
        top + height > box.top &&
        !lid.contains(element) &&
        lid.parentElement?.contains(element)
    )
  }
}

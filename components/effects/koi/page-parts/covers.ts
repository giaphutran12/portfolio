import type { Box } from '@/components/effects/koi/shared/box'

/**
 * On a page that climbs a headline waits under the bar, and its rows come down
 * from behind it. What is behind it must not be drawn on the water, as the
 * water lies over the headline.
 */
export class Covers {
  private found: HTMLElement[] = []
  private boxes: { lid: HTMLElement; bottom: number; top: number }[] = []

  /** Finds the headlines that wait, once the page is laid out. */
  find(root: ParentNode) {
    this.found = Array.from(
      root.querySelectorAll<HTMLElement>('h2, h3')
    ).filter((headline) => getComputedStyle(headline).position === 'sticky')
  }

  /** Looks where they are now. Once for every picture. */
  look(windowHeight: number) {
    this.boxes = this.found
      .map((lid) => {
        const { top, bottom } = lid.getBoundingClientRect()
        return { lid, top, bottom }
      })
      .filter(({ top, bottom }) => bottom > 0 && top < windowHeight)
  }

  /** True for something that is at least partly behind a headline. */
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

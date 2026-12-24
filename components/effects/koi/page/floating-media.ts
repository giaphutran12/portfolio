import type { Covers } from '@/components/effects/koi/page-parts/covers'
import type { Box } from '@/components/effects/koi/shared/box'

import type { Film, Float } from '@/components/effects/koi/water/film-pictures'
import { touches } from '@/components/effects/koi/water/touched-areas'

const MOST_FILMS = 2
const MOST_PHOTOS = 8
/** Milliseconds between two searches of the page. */
const SEARCHES = 500

/** Films, photos and buttons that lie on the water. */
export class Floats {
  private found: readonly HTMLElement[] = []
  private foundAt = Number.NEGATIVE_INFINITY
  private readonly lids: Covers

  constructor(lids: Covers) {
    this.lids = lids
  }

  /** The page is only searched twice a second, it rarely changes. */
  private floating(now: number): readonly HTMLElement[] {
    if (now - this.foundAt > SEARCHES) {
      this.foundAt = now
      this.found = Array.from(document.querySelectorAll('[data-floats]'))
    }
    return this.found
  }

  /**
   * Films and photos under a body are bent with the surface, the films while
   * they play. Everything else that floats, such as buttons, stays dry.
   */
  read(
    wet: readonly Box[],
    { now, offset, most }: { now: number; offset: number; most: number }
  ): { floats: Float[]; films: Film[] } {
    const floats: Float[] = []
    const films: Film[] = []
    let playing = 0
    let photos = 0
    for (const element of this.floating(now)) {
      const box = floatOf(element, offset, most)
      if (!box) continue
      const media = mediaOf(element)
      if (!media) {
        floats.push(box)
        continue
      }
      if (!wet.some((spot) => touches(spot, box))) continue
      if (this.lids.hides(element, element.getBoundingClientRect())) continue
      const isFilm = media instanceof HTMLVideoElement
      if (isFilm ? playing >= MOST_FILMS : photos >= MOST_PHOTOS) continue
      const frame = floatOf(media, offset, most)
      if (!frame) continue
      if (isFilm) playing += 1
      else photos += 1
      films.push({
        ...frame,
        corner: Math.max(frame.corner, box.corner),
        media,
        lean: leanOf(media),
        buttons: Array.from(element.querySelectorAll('button')).flatMap(
          (button) => floatOf(button, offset, most) ?? []
        ),
      })
    }
    return { floats, films }
  }
}

/** The film that plays in there, or else its picture. */
function mediaOf(
  element: HTMLElement
): HTMLVideoElement | HTMLImageElement | null {
  const video = element.querySelector('video')
  if (video && video.readyState >= 2 && video.currentTime > 0) return video
  const image = element.querySelector('img')
  const isReady = image?.complete && image.naturalWidth > 0
  return isReady && element.childElementCount < 4 ? image : null
}

const LEANS = new WeakMap<Element, readonly [number, number]>()

/** Which part of a picture shows when it is cut off to fit its frame. */
function leanOf(media: HTMLElement): readonly [number, number] {
  const known = LEANS.get(media)
  if (known) return known
  const parts = getComputedStyle(media).objectPosition.split(' ')
  const [x = 50, y = 50] = parts.map((part) => Number.parseFloat(part))
  const lean = [x / 100, y / 100] as const
  LEANS.set(media, lean)
  return lean
}

/** Null for anything that is not on the canvas, which is `most` tall. */
function floatOf(
  element: HTMLElement,
  offset: number,
  most: number
): Float | null {
  const { left, top, width, height } = element.getBoundingClientRect()
  const isAway = top + offset > most || top + offset + height < 0
  if (!width || isAway) return null
  const scale = element.offsetWidth ? width / element.offsetWidth : 1
  const corner = Number.parseFloat(getComputedStyle(element).borderRadius)
  return {
    left,
    top: top + offset,
    width,
    height,
    corner: Math.min((corner || 0) * scale, height / 2, width / 2),
  }
}

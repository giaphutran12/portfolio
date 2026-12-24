import type { Covers } from '@/components/effects/koi/page-parts/covers'
import type { Box } from '@/components/effects/koi/shared/box'

import type { Film, Float } from '@/components/effects/koi/water/film-pictures'
import { touches } from '@/components/effects/koi/water/touched-areas'

const MOST = { films: 2, photos: 8 } as const
const SEARCHES = 500

interface CanvasPlace {
  offset: number
  canvasHeight: number
}

export class Floats {
  private found: readonly HTMLElement[] = []
  private foundAt = Number.NEGATIVE_INFINITY
  private readonly lids: Covers

  constructor(lids: Covers) {
    this.lids = lids
  }

  private floating(nowMs: number): readonly HTMLElement[] {
    if (nowMs - this.foundAt > SEARCHES) {
      this.foundAt = nowMs
      this.found = Array.from(document.querySelectorAll('[data-floats]'))
    }
    return this.found
  }

  read(
    wet: readonly Box[],
    { nowMs, ...place }: { nowMs: number } & CanvasPlace
  ): { floats: Float[]; films: Film[] } {
    const floats: Float[] = []
    const films: Film[] = []
    for (const element of this.floating(nowMs)) {
      const box = floatOf(element, place)
      if (!box) continue
      const media = mediaOf(element)
      if (!media) floats.push(box)
      else if (this.isBent(element, box, wet)) {
        films.push(...filmOf(element, media, box, place))
      }
    }
    return { floats, films: asManyAsTheCardTakes(films) }
  }

  private isBent(element: HTMLElement, box: Box, wet: readonly Box[]) {
    if (!wet.some((spot) => touches(spot, box))) return false
    return !this.lids.hides(element, element.getBoundingClientRect())
  }
}

function asManyAsTheCardTakes(films: readonly Film[]): Film[] {
  const isPlaying = ({ media }: Film) => media instanceof HTMLVideoElement
  const playing = films.filter(isPlaying).slice(0, MOST.films)
  const photos = films.filter((film) => !isPlaying(film)).slice(0, MOST.photos)
  return [...playing, ...photos]
}

function filmOf(
  element: HTMLElement,
  media: Film['media'],
  box: Float,
  place: CanvasPlace
): Film[] {
  const frame = floatOf(media, place)
  if (!frame) return []
  const buttons = [...element.querySelectorAll('button')]
  return [
    {
      ...frame,
      corner: Math.max(frame.corner, box.corner),
      media,
      lean: leanOf(media),
      buttons: buttons.flatMap((button) => floatOf(button, place) ?? []),
    },
  ]
}

function mediaOf(element: HTMLElement): Film['media'] | null {
  const video = element.querySelector('video')
  if (video && video.readyState >= 2 && video.currentTime > 0) return video
  const image = element.querySelector('img')
  const isReady = image?.complete && image.naturalWidth > 0
  return isReady && element.childElementCount < 4 ? image : null
}

const LEANS = new WeakMap<Element, readonly [number, number]>()

function leanOf(media: HTMLElement): readonly [number, number] {
  const known = LEANS.get(media)
  if (known) return known
  const parts = getComputedStyle(media).objectPosition.split(' ')
  const [x = 50, y = 50] = parts.map((part) => Number.parseFloat(part))
  const lean = [x / 100, y / 100] as const
  LEANS.set(media, lean)
  return lean
}

function floatOf(
  element: HTMLElement,
  { offset, canvasHeight }: CanvasPlace
): Float | null {
  const { left, top, width, height } = element.getBoundingClientRect()
  const isAway = top + offset > canvasHeight || top + offset + height < 0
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

import { MOST_SLIP_PX } from '@/components/effects/koi/motion/window-lag'
import { clamp, rise } from '@/components/effects/koi/shared/numbers'
import { HEADER_PX } from '@/components/effects/koi/shared/window-view'
import { MARGIN, PUSH, RESTS } from './staying-in-window'
import type { World } from './world'

/** Quickest the koi is led back from the sides of the window, in pixels a tick. */
const LED = 12
/** In the water, going up: from here on down the window takes it along. */
const TAKEN_ALONG = [0.62, 0.8] as const
/** The same on a page that climbs, where up is the way of the whole story. */
const CLIMBS_ALONG = [0.4, 0.56] as const

/**
 * The reader goes back up. The koi swims after the window by itself, and the
 * lower it has fallen in it, the more the window takes it along.
 */
export function takenAlong({
  mainAnimal,
  view,
  scrolledPx,
  readerJumped,
  climbs,
}: World): number {
  if (scrolledPx >= 0 || readerJumped) return 0
  const [from, to] = climbs ? CLIMBS_ALONG : TAKEN_ALONG
  const parts = Math.ceil(-scrolledPx / 12)
  const part = -scrolledPx / parts
  let y = (mainAnimal.nose.y - (view.top - scrolledPx)) / view.height
  let along = 0
  for (let i = 0; i < parts; i++) {
    const share = rise(from, to, y)
    along -= part * share
    y += (part * (1 - share)) / view.height
  }
  return Math.min(along, scrolledPx + MOST_SLIP_PX)
}

/** It never swims out of the window by itself: near an edge it is held. */
export function keepKoiIn({ mainAnimal, view, secondsSinceScroll }: World) {
  const { x, y } = mainAnimal.nose
  /** To the side it wanders a little farther, and is led back softly. */
  const aside = clamp(x, LED, view.width - LED) - x
  const wide =
    secondsSinceScroll < RESTS ? clamp(x, MARGIN, view.width - MARGIN) : x
  const across = clamp((aside || wide - x) * 0.25, -LED, LED)
  if (across !== 0) {
    mainAnimal.swimmingBody.shift(across, 0)
    mainAnimal.animalBody.shift(across, 0)
  }
  const high = view.top + HEADER_PX + MARGIN
  /** It swims nose up, so its neck is the lower end of the head. */
  const skull =
    secondsSinceScroll < RESTS ? mainAnimal.length * mainAnimal.skull : 0
  const low = view.top + view.height - MARGIN - skull
  const off = clamp(y, high, low) - y
  if (off !== 0 && Math.abs(off) < view.height * 0.5) {
    mainAnimal.carry(clamp(off, -PUSH, PUSH))
  }
}

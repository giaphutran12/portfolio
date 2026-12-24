import type { Words } from '@/components/effects/koi/page-parts/word-pictures'
import type { Box } from '@/components/effects/koi/shared/box'
import type { Band } from '@/components/effects/koi/water/pond'
import { fallStretchOf } from '@/components/effects/koi/world/climbing-world'
import type { World } from '@/components/effects/koi/world/world'
import { holdPlace, isClimbing } from '@/lib/climb'

/** The dragon circles these, and flies across them. */
const LAST_WORDS = '#contact h2'
/** Things lower than this are buttons, and count as words. */
const LEAST_PICTURE = 90

/** Tells the world where the page is empty. */
export function* layRoom(
  world: World,
  found: readonly Words[],
  width: number
): Generator<void> {
  const { scrollY } = window
  const last = document.querySelector(LAST_WORDS)
  const end = last?.getBoundingClientRect()
  world.lastWords = end?.width
    ? {
        x: end.left + end.width / 2,
        y: world.waterHeightOf(end.top + scrollY + end.height / 2),
      }
    : null
  const words = found.flatMap(({ element, lines }) => {
    /** It is meant to fly over those. */
    if (element === last) return []
    const home = element.getBoundingClientRect()
    return lines.map((line) => ({
      ...line,
      left: home.left + line.left,
      top: world.waterHeightOf(home.top + scrollY + line.top),
      isPicture: false,
    }))
  })
  const floating = [...document.querySelectorAll('[data-floats]')]
  const rest = floating.map((element) => {
    const box = element.getBoundingClientRect()
    return {
      left: box.left,
      top: world.waterHeightOf(box.top + scrollY),
      width: box.width,
      height: box.height,
      isPicture: box.height >= LEAST_PICTURE,
    }
  })
  const people = peopleIn(document.querySelector('footer [role="img"]'))
  world.people = people && {
    ...people,
    top: world.waterHeightOf(people.top + scrollY),
  }
  const crowd = people
    ? [
        {
          ...people,
          top: world.waterHeightOf(people.top + scrollY),
          isPicture: false,
          isPeople: true,
        },
      ]
    : []
  const { scrollHeight } = document.documentElement
  yield
  yield* world.emptySpace.lay(width, scrollHeight, [
    ...words,
    ...rest,
    ...crowd,
  ])
}

/** Where the river runs, where the fall is, and where the last picture stands. */
export function layRiver(
  world: World,
  { width, height }: { width: number; height: number }
) {
  const { scrollY } = window
  const rect = document.querySelector('[data-falls]')?.getBoundingClientRect()
  const start = (rect?.top ?? 0) + scrollY
  const travel = (rect?.height ?? 0) - height
  const climbs = isClimbing()
  world.fallStretch =
    travel > height ? fallStretchOf(climbs, { top: start, travel }) : null
  const top = world.fallStretch?.start ?? 0
  world.river.lay({
    width,
    height: document.documentElement.scrollHeight,
    fall: world.fallStretch ? { top, bottom: top + height } : null,
    isBelow: climbs,
  })
  world.fallScene.planCamera(width, height)
  const picture = document
    .querySelector('footer [role="img"]')
    ?.getBoundingClientRect()
  /** On a page that climbs the last picture is above everything. */
  const hasFloor = !climbs && picture?.height
  world.floor = hasFloor
    ? world.waterHeightOf(picture.top + scrollY)
    : Number.POSITIVE_INFINITY
}

/**
 * Gives the fall the length of its story, or takes it back. A reader who is
 * already below it stays with the same words.
 */
export function openFalls(isOpen: boolean) {
  const root = document.documentElement
  const open = () => {
    if (isOpen) root.dataset.pond = 'open'
    else delete root.dataset.pond
  }
  if (isClimbing()) {
    holdPlace(open)
    return
  }
  const mark = document.querySelector('[data-falls] + *')
  const before = mark?.getBoundingClientRect().top ?? 0
  open()
  const after = mark?.getBoundingClientRect().top ?? 0
  if (before < 0 && Math.abs(after - before) > 1) {
    window.scrollBy({ top: after - before, behavior: 'instant' })
  }
}

/** The colour a section really has. Cream, if it cannot be read. */
export function groundOf(element: Element): Band['ground'] {
  const { backgroundColor } = getComputedStyle(element)
  const [r, g, b] = backgroundColor.match(/[\d.]+/g)?.map(Number) ?? []
  if (r === undefined || g === undefined || b === undefined) {
    console.warn(
      `[koi] a light section has no plain colour: ${backgroundColor}`
    )
    return [0.937, 0.906, 0.847]
  }
  return [r / 255, g / 255, b / 255]
}

/** The last pictures as they are drawn, and the most the people take of any. */
const PICTURE = { width: 2560, height: 1440 } as const
const PEOPLE = { right: 0.5, top: 0.1, phoneTop: 0.5 } as const

/**
 * The people on the left of the last picture. The dragon flies beside them.
 * The picture fills its box from the lower left corner.
 */
function peopleIn(picture: Element | null): Box | null {
  const box = picture?.getBoundingClientRect()
  if (!(picture && box && box.height > 0)) return null
  if (box.height > box.width) {
    const height = box.height * (1 - PEOPLE.phoneTop)
    return {
      left: box.left,
      top: box.bottom - height,
      width: box.width,
      height,
    }
  }
  const scale = Math.max(box.width / PICTURE.width, box.height / PICTURE.height)
  const top = Math.max(
    box.top,
    box.bottom - PICTURE.height * scale * (1 - PEOPLE.top)
  )
  return {
    left: box.left,
    top,
    width: Math.min(box.width, PICTURE.width * scale * PEOPLE.right),
    height: box.bottom - top,
  }
}

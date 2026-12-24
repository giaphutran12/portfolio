import type { Words } from '@/components/effects/koi/page-parts/find-words'
import type { Box } from '@/components/effects/koi/shared/box'
import type { Band } from '@/components/effects/koi/water/pond'
import { fallStretchOf } from '@/components/effects/koi/world/climbing-world'
import type { World } from '@/components/effects/koi/world/world'
import { holdPlace, isClimbing } from '@/lib/climb'

/** The dragon circles these, and flies across them. */
const LAST_WORDS = '#contact h2'
const LAST_PICTURE = 'footer [role="img"]'
/** Things lower than this are buttons, and count as words. */
const LEAST_PICTURE = 90

const boxOfFirst = (selector: string) =>
  document.querySelector(selector)?.getBoundingClientRect()

/** From a box in the window to one in the water. */
const inWater = (world: World, { left, top, width, height }: Box): Box => ({
  left,
  top: world.waterHeightOf(top + window.scrollY),
  width,
  height,
})

/** Tells the world where the page is empty. */
export function* layRoom(
  world: World,
  found: readonly Words[],
  width: number
): Generator<void> {
  world.lastWords = middleOfLastWords(world)
  const people = peopleIn(boxOfFirst(LAST_PICTURE))
  world.people = people && inWater(world, people)
  const occupied = [
    ...linesOfWords(world, found),
    ...floatingThings(world),
    ...(world.people
      ? [{ ...world.people, isPicture: false, isPeople: true }]
      : []),
  ]
  const { scrollHeight } = document.documentElement
  yield
  yield* world.emptySpace.lay(width, scrollHeight, occupied)
}

function middleOfLastWords(world: World) {
  const end = boxOfFirst(LAST_WORDS)
  if (!end?.width) return null
  const middle = end.top + window.scrollY + end.height / 2
  return { x: end.left + end.width / 2, y: world.waterHeightOf(middle) }
}

/** Not the last words: it is meant to fly over those. */
function linesOfWords(world: World, found: readonly Words[]) {
  const last = document.querySelector(LAST_WORDS)
  return found
    .filter(({ element }) => element !== last)
    .flatMap(({ element, lines }) => {
      const home = element.getBoundingClientRect()
      return lines.map((line) => {
        const left = home.left + line.left
        const top = home.top + line.top
        const box = inWater(world, { ...line, left, top })
        return { ...box, isPicture: false }
      })
    })
}

const floatingThings = (world: World) =>
  [...document.querySelectorAll('[data-floats]')].map((element) => {
    const box = inWater(world, element.getBoundingClientRect())
    return { ...box, isPicture: box.height >= LEAST_PICTURE }
  })

/** Where the river runs, where the fall is, and where the last picture stands. */
export function layRiver(
  world: World,
  { width, height }: { width: number; height: number }
) {
  const climbs = isClimbing()
  world.fallStretch = findFall(height, climbs)
  const top = world.fallStretch?.start ?? 0
  world.river.lay({
    width,
    height: document.documentElement.scrollHeight,
    fall: world.fallStretch ? { top, bottom: top + height } : null,
    isBelow: climbs,
  })
  world.fallScene.planCamera(width, height)
  world.floor = floorOf(world, climbs)
}

/** The fall is there once its section is longer than two windows. */
function findFall(windowHeight: number, climbs: boolean) {
  const box = boxOfFirst('[data-falls]')
  const travel = (box?.height ?? 0) - windowHeight
  if (!box || travel <= windowHeight) return null
  return fallStretchOf(climbs, { top: box.top + window.scrollY, travel })
}

/** On a page that climbs the last picture is above everything. */
function floorOf(world: World, climbs: boolean) {
  const picture = boxOfFirst(LAST_PICTURE)
  return climbs || !picture?.height
    ? Number.POSITIVE_INFINITY
    : inWater(world, picture).top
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
function peopleIn(picture: DOMRect | undefined): Box | null {
  if (!picture?.height) return null
  const isTall = picture.height > picture.width
  const { width, height } = isTall ? peopleOnPhone(picture) : peopleOf(picture)
  return { left: picture.left, top: picture.bottom - height, width, height }
}

const peopleOnPhone = ({ width, height }: DOMRect) => ({
  width,
  height: height * (1 - PEOPLE.phoneTop),
})

function peopleOf({ width, height }: DOMRect) {
  const scale = Math.max(width / PICTURE.width, height / PICTURE.height)
  return {
    width: Math.min(width, PICTURE.width * scale * PEOPLE.right),
    height: Math.min(height, PICTURE.height * scale * (1 - PEOPLE.top)),
  }
}

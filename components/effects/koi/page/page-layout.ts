import type { Words } from '@/components/effects/koi/page-parts/find-words'
import type { Box } from '@/components/effects/koi/shared/box'
import type { Band } from '@/components/effects/koi/water/pond'
import { fallStretchOf } from '@/components/effects/koi/world/climbing-world'
import type { World } from '@/components/effects/koi/world/world'
import { holdPlace, isClimbing } from '@/lib/climb'

const LAST_WORDS = '#contact h2'
const LAST_PICTURE = 'footer [role="img"]'
const LEAST_PICTURE = 90

const boxOfFirst = (selector: string) =>
  document.querySelector(selector)?.getBoundingClientRect()

const inWater = (world: World, { left, top, width, height }: Box): Box => ({
  left,
  top: world.waterHeightOf(top + window.scrollY),
  width,
  height,
})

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

function findFall(windowHeight: number, climbs: boolean) {
  const box = boxOfFirst('[data-falls]')
  const travel = (box?.height ?? 0) - windowHeight
  if (!box || travel <= windowHeight) return null
  return fallStretchOf(climbs, { top: box.top + window.scrollY, travel })
}

function floorOf(world: World, climbs: boolean) {
  const picture = boxOfFirst(LAST_PICTURE)
  return climbs || !picture?.height
    ? Number.POSITIVE_INFINITY
    : inWater(world, picture).top
}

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

const PICTURE = { width: 2560, height: 1440 } as const
const PEOPLE = { right: 0.5, top: 0.1, phoneTop: 0.5 } as const

function peopleIn(picture: DOMRect | undefined): Box | null {
  if (!picture?.height) return null
  const { left, bottom, width, height } = picture
  const isPhone = height > width
  const scale = Math.max(width / PICTURE.width, height / PICTURE.height)
  const right = PICTURE.width * scale * PEOPLE.right
  const usual = PICTURE.height * scale * (1 - PEOPLE.top)
  const tall = isPhone
    ? height * (1 - PEOPLE.phoneTop)
    : Math.min(height, usual)
  return {
    left,
    top: bottom - tall,
    width: isPhone ? width : Math.min(width, right),
    height: tall,
  }
}

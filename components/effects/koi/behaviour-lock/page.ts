import type { Box } from '@/components/effects/koi/shared/box'

import {
  ClimbingWorld,
  fallStretchOf,
} from '@/components/effects/koi/world/climbing-world'
import { World } from '@/components/effects/koi/world/world'

export interface Screen {
  width: number
  height: number
}

export const COMPUTER: Screen = { width: 1440, height: 810 }
export const PHONE: Screen = { width: 360, height: 780 }

const PAGE_HEIGHT_PX = 36_000
const FALL_TRAVEL_PX = 7200

export const FALL_START_PX = 9940
export const FALL_END_PX = FALL_START_PX + FALL_TRAVEL_PX
export const BELOW_THE_FALL_PX = FALL_END_PX + 3000
export const LAST_WORDS_SCROLL_PX = 30_000

export const CLIMBING_FALL_TOP_PX = 12_000
export const CLIMBING_FALL_FOOT_PX = CLIMBING_FALL_TOP_PX + FALL_TRAVEL_PX

export interface WaterMarks {
  splashes: number
  rings: number
  streaks: number
}

export interface Visit {
  world: World
  marks: WaterMarks
}

function countingStage(marks: WaterMarks) {
  return {
    splash: () => {
      marks.splashes += 1
    },
    ring: () => {
      marks.rings += 1
    },
    streak: () => {
      marks.streaks += 1
    },
  }
}

function paragraphsDownThePage({ width }: Screen): (Box & {
  isPicture: boolean
})[] {
  return Array.from({ length: 40 }, (_, i) => ({
    left: width * (i % 2 === 0 ? 0.08 : 0.5),
    top: 400 + i * 720,
    width: width * 0.38,
    height: i % 5 === 0 ? 320 : 140,
    isPicture: i % 5 === 0,
  }))
}

function layPage(world: World, screen: Screen) {
  const { width, height } = screen
  world.fallScene.planCamera(width, height)
  for (const _ of world.emptySpace.lay(
    width,
    PAGE_HEIGHT_PX,
    paragraphsDownThePage(screen)
  ));
}

const newMarks = (): WaterMarks => ({ splashes: 0, rings: 0, streaks: 0 })

const windowTall = (top: number, { height }: Screen) => ({
  top,
  bottom: top + height,
})

function placeLastWords(world: World, { width, height }: Screen) {
  const top = world.waterHeightOf(LAST_WORDS_SCROLL_PX)
  world.lastWords = { x: width / 2, y: top + height / 2 }
  world.people = {
    left: 0,
    top: top + height * 1.4,
    width: width * 0.5,
    height: height * 0.6,
  }
  world.floor = top + height * 1.2
}

export function visitAt(screen: Screen, scroll: number, seed = 4): Visit {
  const marks = newMarks()
  const view = { ...screen, top: scroll }
  const world = new World(view, countingStage(marks), { seed })
  world.river.lay({
    width: screen.width,
    height: PAGE_HEIGHT_PX - FALL_TRAVEL_PX,
    fall: windowTall(FALL_START_PX, screen),
  })
  world.fallStretch = { start: FALL_START_PX, travel: FALL_TRAVEL_PX }
  layPage(world, screen)
  placeLastWords(world, screen)
  world.start(scroll)
  return { world, marks }
}

export function climbingVisitAt(screen: Screen, scroll: number): Visit {
  const marks = newMarks()
  const view = { ...screen, top: scroll }
  const world = new ClimbingWorld(view, countingStage(marks), { seed: 4 })
  world.river.lay({
    width: screen.width,
    height: PAGE_HEIGHT_PX,
    fall: windowTall(CLIMBING_FALL_FOOT_PX, screen),
    isBelow: true,
  })
  world.fallStretch = fallStretchOf(true, {
    top: CLIMBING_FALL_TOP_PX,
    travel: FALL_TRAVEL_PX,
  })
  layPage(world, screen)
  world.start(scroll)
  return { world, marks }
}

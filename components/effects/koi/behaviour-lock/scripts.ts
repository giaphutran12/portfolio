import type { World } from '@/components/effects/koi/world/world'
import {
  BELOW_THE_FALL_PX,
  CLIMBING_FALL_FOOT_PX,
  CLIMBING_FALL_TOP_PX,
  climbingVisitAt,
  FALL_END_PX,
  FALL_START_PX,
  LAST_WORDS_SCROLL_PX,
  type Screen,
  type Visit,
  visitAt,
} from './page'

export interface Script {
  name: string
  seconds: number
  open: (screen: Screen) => Visit
  scrollAt: (second: number) => number
  eachTick?: (world: World, tick: number) => void
}

type Leg = readonly [seconds: number, pxPerSecond: number]

function scrolling(from: number, legs: readonly Leg[]) {
  return (second: number) => {
    let scroll = from
    let left = second
    for (const [seconds, pxPerSecond] of legs) {
      const spent = Math.min(left, seconds)
      scroll += spent * pxPerSecond
      left -= spent
    }
    return scroll
  }
}

const SECOND = 60

function feedEvery(seconds: number, pieces: number) {
  const spots = [
    [0.3, 0.35],
    [0.75, 0.6],
    [0.5, 0.25],
    [0.2, 0.7],
    [0.65, 0.45],
  ] as const
  return (world: World, tick: number) => {
    const piece = (tick - SECOND) / (seconds * SECOND)
    if (piece < 0 || piece >= pieces || !Number.isInteger(piece)) return
    const [across, down] = spots[piece % spots.length] ?? spots[0]
    const { width, height, top } = world.view
    world.feed(width * across, top + height * down)
  }
}

function feedAHandful(world: World, tick: number) {
  if (tick !== 13 * SECOND) return
  const { width, height, top } = world.view
  for (const across of [0.4, 0.44, 0.6]) {
    world.feed(width * across, top + height * 0.5)
  }
}

function dropOneInHisWay(world: World, tick: number) {
  if (tick !== 13.7 * SECOND && tick !== 15 * SECOND) return
  const { x, y, heading } = world.flight
  const turned = heading + (tick < 14 * SECOND ? 0.9 : -0.9)
  world.feed(x + Math.cos(turned) * 260, y + Math.sin(turned) * 260)
}

function pointerStartlesTheKoi(world: World, tick: number) {
  const { x, y } = world.mainAnimal.nose
  if (tick === 5 * SECOND) world.rush = { x: x + 40, y: y + 20, speed: 3000 }
  if (tick === 7 * SECOND) world.gaze = { x: x + 200, y: y - 200 }
}

function loaderKoiHandsOver(world: World, tick: number) {
  const { width, height } = world.view
  world.arrival.guide =
    tick < SECOND
      ? () => ({
          spine: Array.from({ length: 12 }, (_, i) => ({
            x: width * 0.5 + Math.sin(i * 0.4 + tick * 0.1) * 6,
            y: height * 0.55 + i * 14 - tick,
          })),
          speed: 60,
          isAwaited: true,
        })
      : () => null
}

const JUMP_AWAY_AND_BACK = [
  [2, 0],
  [2, BELOW_THE_FALL_PX],
  [6, 400],
  [9, FALL_START_PX + 4600],
  [12, BELOW_THE_FALL_PX + 9000],
  [15, 0],
] as const

function jumping(second: number) {
  let scroll = 0
  for (const [from, to] of JUMP_AWAY_AND_BACK) if (second >= from) scroll = to
  return scroll
}

export const SCRIPTS: readonly Script[] = [
  {
    name: 'the loader koi hands over',
    seconds: 4,
    open: (screen) => visitAt(screen, 0),
    scrollAt: () => 0,
    eachTick: loaderKoiHandsOver,
  },
  {
    name: 'swim',
    seconds: 16,
    open: (screen) => visitAt(screen, 0),
    scrollAt: scrolling(0, [
      [4, 0],
      [5, 350],
      [2, 0],
      [3, -400],
      [2, 1500],
    ]),
    eachTick: pointerStartlesTheKoi,
  },
  {
    name: 'climb the fall, coil and take off',
    seconds: 20,
    open: (screen) => visitAt(screen, FALL_START_PX - 1400),
    scrollAt: scrolling(FALL_START_PX - 1400, [
      [15, 540],
      [2, 0],
      [3, 540],
    ]),
  },
  {
    name: 'back up through the fall',
    seconds: 18,
    open: (screen) => visitAt(screen, FALL_END_PX + 900),
    scrollAt: scrolling(FALL_END_PX + 900, [
      [2, 0],
      [14, -700],
      [2, 0],
    ]),
  },
  {
    name: 'scroll over the page as a dragon',
    seconds: 19,
    open: (screen) => visitAt(screen, BELOW_THE_FALL_PX),
    scrollAt: scrolling(BELOW_THE_FALL_PX, [
      [3, 200],
      [3, -200],
      [2.5, 900],
      [2.5, -900],
      [1.5, 5000],
      [1.5, 0],
      [1.5, -5000],
      [3.5, 0],
    ]),
  },
  {
    name: 'rest and dance',
    seconds: 18,
    open: (screen) => visitAt(screen, BELOW_THE_FALL_PX),
    scrollAt: () => BELOW_THE_FALL_PX,
  },
  {
    name: 'dance round the last words',
    seconds: 12,
    open: (screen) => visitAt(screen, LAST_WORDS_SCROLL_PX),
    scrollAt: () => LAST_WORDS_SCROLL_PX,
  },
  {
    name: 'feed the koi five times',
    seconds: 14,
    open: (screen) => visitAt(screen, 1200),
    scrollAt: () => 1200,
    eachTick: feedEvery(2, 5),
  },
  {
    name: 'feed the dragon, one by one and by the handful',
    seconds: 20,
    open: (screen) => visitAt(screen, BELOW_THE_FALL_PX),
    scrollAt: () => BELOW_THE_FALL_PX,
    eachTick: (world, tick) => {
      feedEvery(2.4, 5)(world, tick)
      feedAHandful(world, tick)
      dropOneInHisWay(world, tick)
    },
  },
  {
    name: 'leave and come back',
    seconds: 18,
    open: (screen) => visitAt(screen, 0),
    scrollAt: jumping,
  },
  {
    name: 'a page that climbs',
    seconds: 18,
    open: (screen) => climbingVisitAt(screen, CLIMBING_FALL_FOOT_PX + 900),
    scrollAt: scrolling(CLIMBING_FALL_FOOT_PX + 900, [
      [1, 0],
      [11, -800],
      [2, 0],
      [4, (CLIMBING_FALL_TOP_PX - CLIMBING_FALL_FOOT_PX) / -8],
    ]),
  },
]

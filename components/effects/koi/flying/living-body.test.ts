import { describe, expect, test } from 'bun:test'
import {
  BELOW_THE_FALL_PX,
  COMPUTER,
  LAST_WORDS_SCROLL_PX,
  PHONE,
  type Screen,
  visitAt,
} from '@/components/effects/koi/behaviour-lock/page'
import {
  averageRearBend,
  type RearBend,
  rearBendOf,
} from '@/components/effects/koi/behaviour-lock/rear-bend'
import {
  type Point,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import type { World } from '@/components/effects/koi/world/world'

const LIVES = [4, 9, 13]
const SCREENS = [COMPUTER, PHONE]
const VISITS = SCREENS.flatMap((screen) =>
  LIVES.map((life) => ({ ...screen, life }))
)
const TICKS_PER_SECOND = 60
const SECONDS = 40
const SECONDS_TO_COME_IN = 2
const SECONDS_BEFORE_A_BITE = 1.25
const SECONDS_AFTER_A_BITE = 0.25
const LEAST_STRIDE_PX = 14
const DEGREES_PER_RADIAN = 180 / Math.PI

const FOOD_SPOTS = [
  [0.3, 0.35],
  [0.75, 0.6],
  [0.5, 0.25],
  [0.2, 0.7],
  [0.65, 0.45],
  [0.8, 0.3],
  [0.35, 0.6],
] as const

interface Life {
  bends: RearBend[]
  headWay: Point[]
  bodyWay: Point[]
  biteTicks: number[]
}

function live(
  { width, height }: Screen,
  seed: number,
  {
    scroll,
    scrolledAt = () => 0,
    eachTick,
  }: {
    scroll: number
    scrolledAt?: (second: number) => number
    eachTick?: (world: World, tick: number) => void
  }
): Life {
  const { world } = visitAt({ width, height }, scroll, seed)
  const { flight, view, mainAnimal } = world
  const life: Life = { bends: [], headWay: [], bodyWay: [], biteTicks: [] }
  let bites = 0
  for (let tick = 0; tick < SECONDS * TICKS_PER_SECOND; tick++) {
    eachTick?.(world, tick)
    world.tick(scroll + scrolledAt(tick / TICKS_PER_SECOND))
    const { x, y } = flight.betweenJaws
    life.headWay.push({ x, y: y - view.top })
    life.bodyWay.push({ x: flight.x, y: flight.y - view.top })
    if (world.bites > bites) life.biteTicks.push(tick)
    bites = world.bites
    if (tick > SECONDS_TO_COME_IN * TICKS_PER_SECOND) {
      life.bends.push(rearBendOf(mainAnimal.animalBody.spine))
    }
  }
  return life
}

const slowlyDownAndUp = (second: number) =>
  70 * (second % 16 < 8 ? second % 16 : 16 - (second % 16))

function feedAllOver(world: World, tick: number) {
  const { width, height, top } = world.view
  if (tick % 144 !== 60) return
  const meal = Math.floor(tick / 144)
  const pieces = meal % 3 === 2 ? 3 : 1
  for (let piece = 0; piece < pieces; piece++) {
    const [across, down] =
      FOOD_SPOTS[(meal + piece * 2) % FOOD_SPOTS.length] ?? FOOD_SPOTS[0]
    world.feed(width * across, top + height * down)
  }
}

function turnsToAndFroDegrees(way: readonly Point[]): number {
  let last = way[0]
  let heading: number | null = null
  let turned = 0
  let net = 0
  for (const spot of way) {
    if (!last) break
    const dx = spot.x - last.x
    const dy = spot.y - last.y
    if (Math.hypot(dx, dy) < LEAST_STRIDE_PX) continue
    const next = Math.atan2(dy, dx)
    const turn = heading === null ? 0 : turnBetween(heading, next)
    turned += Math.abs(turn)
    net += turn
    heading = next
    last = spot
  }
  return (turned - Math.abs(net)) * DEGREES_PER_RADIAN
}

function zigzagPerBite(way: readonly Point[], biteTicks: readonly number[]) {
  const zigzags = biteTicks.map((tick) =>
    turnsToAndFroDegrees(
      way.slice(
        Math.max(0, tick - SECONDS_BEFORE_A_BITE * TICKS_PER_SECOND),
        tick + SECONDS_AFTER_A_BITE * TICKS_PER_SECOND
      )
    )
  )
  return zigzags.reduce((sum, one) => sum + one, 0) / zigzags.length
}

const DOINGS = [
  [
    'while the page moves slowly',
    { scroll: BELOW_THE_FALL_PX, scrolledAt: slowlyDownAndUp },
    0.2,
  ],
  ['in his dance', { scroll: BELOW_THE_FALL_PX }, 0.2],
  ['round the last words', { scroll: LAST_WORDS_SCROLL_PX }, 0.2],
  ['while he eats', { scroll: BELOW_THE_FALL_PX, eachTick: feedAllOver }, 0.2],
] as const

describe('the rear half is never a pole', () => {
  for (const [doing, plan, mostStraight] of DOINGS) {
    test.each(VISITS)(`${doing}, on $width x $height, life $life`, (visit) => {
      const { degrees, nearlyStraightShare } = averageRearBend(
        live(visit, visit.life, plan).bends
      )
      expect(degrees).toBeGreaterThan(100)
      expect(nearlyStraightShare).toBeLessThan(mostStraight)
    })
  }
})

test.each(
  VISITS
)('the head darts at food and the body does not, on $width x $height, life $life', (visit) => {
  const { headWay, bodyWay, biteTicks } = live(visit, visit.life, {
    scroll: BELOW_THE_FALL_PX,
    eachTick: feedAllOver,
  })
  expect(biteTicks.length).toBeGreaterThan(15)
  expect(zigzagPerBite(headWay, biteTicks)).toBeGreaterThan(60)
  expect(zigzagPerBite(bodyWay, biteTicks)).toBeLessThan(50)
})

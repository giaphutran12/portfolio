import { describe, expect, test } from 'bun:test'
import { isDancing } from '@/components/effects/koi/behaviour-lock/dance-show'
import { EmptySpace } from '@/components/effects/koi/flying/empty-space'
import {
  DANCE_ROLL,
  FASTEST_FACE,
} from '@/components/effects/koi/flying/flight'
import { FASTEST_TURN } from '@/components/effects/koi/motion/flight-motion'
import { SmoothPath } from '@/components/effects/koi/motion/smooth-path'
import {
  noteProgress,
  onKoiProgress,
  skipProgress,
} from '@/components/effects/koi/page/loading-progress'
import { TICK } from '@/components/effects/koi/shared/clock'
import {
  rise,
  sample,
  turnBetween,
} from '@/components/effects/koi/shared/numbers'
import { bell, makeDice, Wander } from '@/components/effects/koi/shared/random'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { SwimmingBody } from '@/components/effects/koi/swimming/swimming-body'
import { Trail } from '@/components/effects/koi/swimming/trail'
import { River } from '@/components/effects/koi/water/river'
import { type Activity, World } from './world'

const SCREEN = { width: 1440, height: 900 }
/** The page holds still here while the scene plays. */
const SPAN = { start: 9940, travel: 7200 }
const AFTER = SPAN.start + SPAN.travel
const BOTTOM = 29_500
/** In water heights, which leave out the travel. */
const PICTURE = 28_450 - 7200
const inScene = (at: number) => SPAN.start + at * SPAN.travel

const quietStage: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function worldAt(top: number, seed = 4, screen = SCREEN) {
  const world = new World({ ...screen, top }, quietStage, { seed })
  world.river.lay({
    width: screen.width,
    height: 28_000,
    fall: { top: SPAN.start, bottom: SPAN.start + screen.height },
  })
  world.fallScene.planCamera(screen.width, screen.height)
  world.fallStretch = SPAN
  world.floor = PICTURE
  world.start(top)
  return world
}

/** Runs a world and notes the beats it goes through. */
function beatsOf(
  world: World,
  seconds: number,
  topAt: (seconds: number) => number,
  each: (world: World) => void = () => undefined
) {
  const beats: Activity[] = [world.activity]
  for (let time = 0; time < seconds; time += TICK) {
    world.tick(topAt(time))
    if (beats.at(-1) !== world.activity) beats.push(world.activity)
    each(world)
  }
  return beats
}

/** Share of the body that is in the window. */
function seenOf({ mainAnimal, view }: World): number {
  const { spine } = mainAnimal.animalBody
  const inside = spine.filter(
    ({ x, y }) =>
      x > 0 && x < view.width && y > view.top && y < view.top + view.height
  )
  return inside.length / spine.length
}

const degrees = (angle: number) => (angle * 180) / Math.PI

function koiBody() {
  const body = new SwimmingBody(20, { length: 300, skull: 0.22, dragon: 0 }, 0)
  body.place(0, 0, 0, 120, { bend: 0, roll: 0, depth: 0 })
  return body
}

function swim(body: SwimmingBody, seconds: number, power: number, rate = 1) {
  for (let time = 0; time < seconds; time += 1 / 120) {
    body.step(1 / 120, {
      beat: { rate, power, waves: 0.95 },
      bend: 0,
      roll: 0,
      depth: 0,
      legs: 0,
      brake: 0,
      fins: 0,
    })
  }
}

describe('numbers', () => {
  test('rise and sample stay inside their ends', () => {
    expect(rise(0.2, 0.8, 0)).toBe(0)
    expect(rise(0.2, 0.8, 1)).toBe(1)
    expect(sample([3, 5, 9], 0)).toBe(3)
    expect(sample([3, 5, 9], 1)).toBe(9)
  })

  test('turns take the short way round', () => {
    expect(turnBetween(3, -3)).toBeCloseTo(2 * Math.PI - 6)
  })

  test('the same seed gives the same dice, and a wander stays near home', () => {
    const roll = (seed: number) => {
      const dice = makeDice(seed)
      return [dice(), dice(), bell(dice)]
    }
    expect(roll(3)).toEqual(roll(3))
    expect(roll(3)).not.toEqual(roll(4))
    const wander = new Wander(makeDice(1), 0.5, 2)
    let most = 0
    for (let i = 0; i < 6000; i++) {
      most = Math.max(most, Math.abs(wander.step(1 / 60)))
    }
    expect(most).toBeGreaterThan(0.2)
    expect(most).toBeLessThan(2.5)
  })
})

describe('the swimming body', () => {
  test('a beat moves it along its own axis, and no beat lets it glide out', () => {
    const body = koiBody()
    swim(body, 3, 0.8)
    const { x, y } = body.velocity
    expect(x).toBeGreaterThan(120)
    expect(Math.abs(y)).toBeLessThan(x * 0.35)
    swim(body, 1, 0)
    expect(body.velocity.x).toBeGreaterThan(x * 0.35)
    swim(body, 6, 0)
    expect(body.velocity.x).toBeLessThan(x * 0.6)
  })

  test('it never stretches', () => {
    const body = koiBody()
    swim(body, 2, 1.1, 4)
    let length = 0
    for (const [i, link] of body.links.entries()) {
      const next = body.links[i + 1]
      if (next) length += Math.hypot(next.x - link.x, next.y - link.y)
    }
    expect(length).toBeGreaterThan(297)
    expect(length).toBeLessThan(303)
  })
})

describe('trail and ride', () => {
  test('the body reads what the head did when it was there', () => {
    const trail = new Trail()
    for (let i = 0; i < 100; i++) {
      trail.add(6, { bend: i < 50 ? 0 : 1, roll: 0, depth: i })
    }
    expect(trail.read(60).bend).toBe(1)
    expect(trail.read(420).bend).toBe(0)
  })

  test('a ride starts and ends where it should, without jumps', () => {
    const ride = new SmoothPath([
      [0, 0, 0],
      [100, 0, 10],
      [150, 80, 40],
      [20, 160, 0],
    ])
    expect(ride.at(0)).toEqual([0, 0, 0])
    expect(ride.at(ride.length)).toEqual([20, 160, 0])
    let last = ride.at(0)
    for (let far = 5; far <= ride.length; far += 5) {
      const next = ride.at(far)
      expect(Math.hypot(next[0] - last[0], next[1] - last[1])).toBeLessThan(5.2)
      last = next
    }
  })
})

describe('the river', () => {
  test('runs faster toward the fall, and rests after it', () => {
    const river = new River()
    river.lay({
      width: 1440,
      height: 28_000,
      fall: { top: SPAN.start, bottom: SPAN.start + 900 },
    })
    expect(river.speedAt(0)).toBeLessThan(30)
    expect(river.speedAt(9000)).toBeGreaterThan(river.speedAt(4000))
    expect(river.speedAt(SPAN.start + 1200)).toBe(0)
  })
})

describe('the empty parts of the page', () => {
  const words = (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    width,
    height,
    isPicture: false,
  })

  test('words cost, empty paper does not, pictures only a little', () => {
    const room = new EmptySpace()
    const picture = { ...words(700, 0, 300, 400), isPicture: true }
    for (const _ of room.lay(1400, 1000, [words(100, 100, 300, 60), picture]));
    expect(room.costAt(200, 130)).toBe(1)
    expect(room.costAt(500, 600)).toBe(0)
    expect(room.costAt(800, 200)).toBeGreaterThan(0)
    expect(room.costAt(800, 200)).toBeLessThan(0.3)
  })

  test('it flies round a paragraph instead of over it', () => {
    const room = new EmptySpace()
    for (const _ of room.lay(1400, 1400, [words(500, 500, 400, 260)]));
    const spot = { x: 700, y: 120, heading: Math.PI / 2, speed: 400 }
    let onWords = 0
    for (let time = 0; time < 3; time += TICK) {
      const wish = Math.atan2(1300 - spot.y, 700 - spot.x)
      const aim = room.steer(spot, wish, 3)
      const turn = turnBetween(spot.heading, aim)
      spot.heading += Math.max(-3 * TICK, Math.min(3 * TICK, turn))
      spot.x += Math.cos(spot.heading) * spot.speed * TICK
      spot.y += Math.sin(spot.heading) * spot.speed * TICK
      if (room.costAt(spot.x, spot.y) === 1) onWords += TICK
    }
    expect(spot.y).toBeGreaterThan(1000)
    expect(onWords).toBeLessThan(0.15)
  })
})

describe('one animal', () => {
  test('koi, climber and dragon are the same figure from top to bottom', () => {
    const world = worldAt(0)
    const { animalBody } = world.mainAnimal
    const beats = beatsOf(world, 26, (time) => time * 760)
    expect(beats).toEqual(['swim', 'scene', 'fly'])
    expect(world.fallScene.animalBody).toBe(animalBody)
    expect(world.flight.animalBody).toBe(animalBody)
    expect(animalBody.shapes).toHaveLength(4)
  })

  test('only the leader climbs, the others are swept down', () => {
    const start = SPAN.start - 2200
    const world = worldAt(start)
    beatsOf(world, 4, () => start)
    expect(world.others.length).toBeGreaterThan(1)
    const isSeen = ({ animalBody }: (typeof world.others)[number]) =>
      animalBody.spine.some(({ y }) => y < world.view.top + world.view.height)
    beatsOf(
      world,
      5,
      (time) => Math.min(inScene(0.2), start + time * 1100),
      ({ storyProgress, activity, others }) => {
        if (activity === 'scene' && storyProgress > 0.05) {
          expect(others.filter(isSeen)).toHaveLength(0)
        }
      }
    )
    expect(world.activity).toBe('scene')
  })

  test('nothing jumps where one way of moving hands over to the next', () => {
    const world = worldAt(7000)
    const { spine } = world.mainAnimal.animalBody
    let last: { x: number; y: number }[] | null = null
    let top = 0
    let worst = 0
    let largest = 0
    let size = 0
    beatsOf(
      world,
      27,
      (time) => 7000 + time * 420,
      ({ view, mainAnimal }) => {
        const now = spine.map(({ x, y }) => ({ x, y: y - view.top }))
        if (last && !world.takeJump()) {
          for (const [i, spot] of now.entries()) {
            const was = last[i]
            if (!was) continue
            worst = Math.max(worst, Math.hypot(spot.x - was.x, spot.y - was.y))
          }
          const unit = mainAnimal.animalBody.head.frame.unit
          if (size > 0) largest = Math.max(largest, Math.abs(unit / size - 1))
          size = unit
        }
        last = now
        top = view.top
      }
    )
    expect(top).toBeGreaterThanOrEqual(SPAN.start)
    /** The tip of the tail is quickest, where the coil lets go of it. */
    expect(worst).toBeLessThan(50)
    expect(largest).toBeLessThan(0.05)
  })

  test.each([
    300, 700, 1300,
  ])('the koi swims against the water to the fall at %d px/s', (pace) => {
    {
      const world = worldAt(2600)
      beatsOf(world, 2, () => 2600)
      let worst = 0
      beatsOf(
        world,
        (SPAN.start - 2600) / pace,
        (time) => 2600 + time * pace,
        ({ activity, mainAnimal }) => {
          if (activity !== 'swim') return
          worst = Math.max(
            worst,
            Math.abs(turnBetween(-Math.PI / 2, mainAnimal.heading))
          )
        }
      )
      expect(degrees(worst)).toBeLessThan(75)
    }
  })

  test('the picture stands where the scroll stands, and goes back with it', () => {
    const world = worldAt(inScene(0.4))
    expect(world.activity).toBe('scene')
    for (const at of [0.4, 0.9, 0.3, 0.6]) {
      beatsOf(world, 2.5, () => inScene(at))
      expect(world.storyProgress).toBeCloseTo(at, 3)
    }
    const beats = beatsOf(world, 9, (time) => inScene(0.6) - time * 700)
    expect(beats).toEqual(['scene', 'swim'])
  })

  test('the picture never runs ahead of the scroll or against it', () => {
    const world = worldAt(inScene(0.1))
    beatsOf(world, 1, () => inScene(0.1))
    let last = world.storyProgress
    for (let time = 0; time < 5; time += TICK) {
      const top = inScene(0.1 + time * 0.14)
      world.tick(top)
      expect(world.storyProgress).toBeGreaterThanOrEqual(last)
      expect(world.storyProgress).toBeLessThanOrEqual(
        (top - SPAN.start) / SPAN.travel + 1e-9
      )
      last = world.storyProgress
    }
  })
})

describe('the dragon stays with the reader', () => {
  test.each([
    0, 90, 300, 800, 1600, 3000,
  ])('down the rest of the page at %d px/s', (pace) => {
    const world = worldAt(AFTER + 60)
    beatsOf(world, 2.5, () => AFTER + 60)
    let gone = 0
    let longest = 0
    let least = 1
    let headIn = 0
    let ticks = 0
    const seconds = pace === 0 ? 30 : Math.min(40, 10_000 / pace + 4)
    beatsOf(
      world,
      seconds,
      (time) => Math.min(BOTTOM - SCREEN.height, AFTER + 60 + time * pace),
      (now) => {
        expect(now.isFlying).toBe(true)
        const seen = seenOf(now)
        const { x, y } = now.flight
        const isIn = x > 0 && x < SCREEN.width && y > now.view.top
        headIn += isIn && y < now.view.top + SCREEN.height ? 1 : 0
        ticks += 1
        least = Math.min(least, seen)
        gone = seen > 0.03 ? 0 : gone + TICK
        longest = Math.max(longest, gone)
      }
    )
    /** While he dances he may be out for a moment, but never for a second. */
    const mostOut = pace > 1000 ? 0.4 : 0.05
    expect(longest).toBeLessThan(pace === 0 ? 1 : mostOut)
    expect(headIn / ticks).toBeGreaterThan(pace > 2000 ? 0.7 : 0.8)
    if (pace > 0 && pace <= 300) expect(least).toBeGreaterThan(0.12)
  })

  test.each([
    0.1, 0.3, 0.5, 0.7, 0.92,
  ])('a jump into the change at %d shows him at once', (at) => {
    const world = worldAt(0)
    beatsOf(world, 1, () => 0)
    beatsOf(world, 0.1, () => inScene(at))
    expect(world.activity).toBe('scene')
    expect(world.storyProgress).toBeCloseTo(at, 1)
    expect(seenOf(world)).toBeGreaterThan(0.5)
  })

  test('left behind in the middle of the change, he hurries after', () => {
    const world = worldAt(inScene(0.1))
    beatsOf(world, 1, () => inScene(0.1))
    beatsOf(world, 0.1, () => BOTTOM - SCREEN.height)
    expect(world.isLate).toBe(true)
    beatsOf(world, 0.9, () => BOTTOM - SCREEN.height)
    expect(world.activity).toBe('fly')
    expect(world.isLate).toBe(false)
    expect(seenOf(world)).toBeGreaterThan(0.3)
  })

  test('after a jump to the end he is there within half a second', () => {
    const world = worldAt(0)
    beatsOf(world, 1, () => 0)
    beatsOf(world, 0.5, () => BOTTOM - SCREEN.height)
    expect(world.activity).toBe('fly')
    expect(seenOf(world)).toBeGreaterThan(0.03)
  })

  test.each([
    [1280, 720],
    [390, 844],
    [820, 1180],
    [1920, 1080],
  ])('a jump to the end brings him into a window of %i by %i', (width, height) => {
    const world = worldAt(0, 4, { width, height })
    let unseen = 0
    beatsOf(
      world,
      14,
      () => BOTTOM - height,
      (now) => {
        unseen = seenOf(now) > 0 ? 0 : unseen + TICK
        expect(unseen).toBeLessThan(0.6)
      }
    )
    expect(seenOf(world)).toBeGreaterThan(0)
  })

  test('left alone he swims out over the edge and comes back, and nothing pushes him', () => {
    for (const [width, height] of [
      [1440, 900],
      [360, 780],
    ] as const) {
      let trips = 0
      for (const seed of [4, 7, 12]) {
        const world = worldAt(AFTER + 900, seed, { width, height })
        world.flight.shift = () => {
          throw new Error('pushed')
        }
        let isOut = false
        let gone = 0
        beatsOf(
          world,
          40,
          () => AFTER + 900,
          ({ flight, mainAnimal, view }) => {
            const isIn = ({ x, y }: { x: number; y: number }) =>
              x > 0 && x < width && y > view.top && y < view.top + height
            if (!(isIn(flight.jawTips) || isOut)) trips += 1
            isOut = !isIn(flight.jawTips)
            /** Seconds that nothing of him is to be seen. */
            gone = mainAnimal.animalBody.spine.some(isIn) ? 0 : gone + TICK
            expect(gone).toBeLessThan(1)
          }
        )
      }
      expect(trips).toBeGreaterThan(4)
    }
  }, 60_000)

  test.each([
    [1440, 900],
    [360, 780],
  ])('at the last words, %d wide, he flies hard over them and never stops', (width, height) => {
    const end = AFTER + 6000
    const world = worldAt(end - 4000, 4, { width, height })
    world.lastWords = { x: width / 2, y: world.waterHeightOf(end) + height / 2 }
    beatsOf(world, 3, () => end - 4000)
    beatsOf(world, 1.6, (time) => Math.min(end, end - 4000 + time * 2500))
    let { x, y } = world.flight
    let still = 0
    let over = 0
    let fast = 0
    let ticks = 0
    let feet: number[] = []
    beatsOf(
      world,
      24,
      () => end,
      ({ flight, lastWords, mainAnimal }) => {
        const speed = Math.hypot(flight.x - x, flight.y - y) / TICK
        ;({ x, y } = flight)
        still = speed < 120 ? still + TICK : 0
        expect(still).toBeLessThan(0.6)
        ticks++
        if (speed > (width < 800 ? 230 : 400)) fast++
        const high = Math.abs(y - (lastWords?.y ?? 0))
        if (high < height * 0.1) over++
        const { animalBody } = mainAnimal
        const now = animalBody.shapes.map(({ palm }, i) => {
          const { at } = animalBody.frameAt(animalBody.seatOf(i))
          return Math.hypot(palm[0] - at[0], palm[1] - at[1], palm[2] - at[2])
        })
        for (const [i, far] of now.entries()) {
          const step = Math.abs(far - (feet[i] ?? far)) / animalBody.unit
          expect(step).toBeLessThan(0.12)
        }
        feet = now
      }
    )
    expect(over / ticks).toBeGreaterThan(0.12)
    expect(fast / ticks).toBeGreaterThan(0.6)
  })

  test.each([
    [1440, 810],
    [360, 780],
  ])('in the last picture, %d wide, his head keeps off the people', (width, height) => {
    const end = AFTER + 6000
    const world = worldAt(end - 3000, 4, { width, height })
    const top = world.waterHeightOf(end)
    const isPhone = width < 800
    world.people = isPhone
      ? { left: 0, top: top + height / 2, width, height: height / 2 }
      : { left: 0, top, width: width / 2, height }
    beatsOf(world, 1.5, (time) => end - 3000 + time * 2000)
    beatsOf(world, 4, () => end)
    let over = 0
    let ticks = 0
    beatsOf(
      world,
      40,
      () => end,
      ({ flight }) => {
        ticks++
        const isOver = isPhone
          ? flight.y > top + height * 0.6
          : flight.x < width * 0.4
        if (isOver) over++
      }
    )
    expect(over / ticks).toBeLessThan(0.1)
  })

  test('on a phone nor does his body hang over them for long', () => {
    const { width, height } = { width: 360, height: 780 }
    const end = AFTER + 6000
    for (const seed of [2, 4, 7]) {
      const world = worldAt(end - 3000, seed, { width, height })
      const top = world.waterHeightOf(end) + height / 2
      world.people = { left: 0, top, width, height: height / 2 }
      beatsOf(world, 1.5, (time) => end - 3000 + time * 2000)
      beatsOf(world, 3, () => end)
      let over = 0
      let ticks = 0
      beatsOf(
        world,
        30,
        () => end,
        ({ mainAnimal }) => {
          ticks++
          const low = Math.max(
            ...mainAnimal.animalBody.spine.map(({ x, y }) =>
              x > 0 && x < width && y < top + height / 2 ? y : 0
            )
          )
          if (low > top + 50) over++
        }
      )
      expect(over / ticks).toBeLessThan(0.4)
    }
  })

  test('on a phone nothing pushes him, by the last picture or while he is scrolled', () => {
    const { width, height } = { width: 360, height: 780 }
    const end = AFTER + 6000
    for (const seed of [2, 4, 7]) {
      const world = worldAt(end - 3000, seed, { width, height })
      const top = world.waterHeightOf(end) + height / 2
      world.people = { left: 0, top, width, height: height / 2 }
      const across: number[] = []
      const { flight } = world
      const shift = flight.shift.bind(flight)
      const still: number[] = []
      let isStill = false
      flight.shift = (x, y) => {
        if (isStill) still.push(Math.hypot(x, y))
        shift(x, y)
      }
      let last = flight.x
      const watch = () => {
        across.push(Math.abs(flight.x - last) / TICK - flight.speed)
        last = flight.x
      }
      beatsOf(world, 1.5, (time) => end - 3000 + time * 2000, watch)
      beatsOf(world, 3, () => end, watch)
      isStill = true
      beatsOf(world, 30, () => end, watch)
      expect(still.filter((far) => far > 0)).toEqual([])
      expect(Math.max(...across)).toBeLessThan(30)
    }
  })

  test('back up he flies home onto his track, and the story runs back', () => {
    const world = worldAt(AFTER + 900)
    beatsOf(world, 3, () => AFTER + 900)
    const beats = beatsOf(world, 14, (time) =>
      Math.max(inScene(0.7), AFTER + 900 - time * 500)
    )
    expect(beats).toEqual(['fly', 'home', 'scene'])
    expect(world.storyProgress).toBeCloseTo(0.7, 2)
  })
})

describe('the face on the way down', () => {
  test.each([
    [1440, 900, 0],
    [1440, 900, 300],
    [1440, 900, 900],
    [390, 844, 0],
    [390, 844, 300],
  ])('in a window of %d by %d at %d px/s it is hardly ever seen from above', (width, height, pace) => {
    const world = worldAt(AFTER + 60, 4, { width, height })
    beatsOf(world, 3, () => AFTER + 60)
    let spell = 0
    let ticks = 0
    let shown = 0
    const { animalBody } = world.mainAnimal
    let { roll } = animalBody.spine[0] ?? { roll: 0 }
    beatsOf(
      world,
      pace === 0 ? 40 : 9000 / pace,
      (time) => AFTER + 60 + time * pace,
      () => {
        const { up, side } = animalBody.head.frame
        /** Tipped farther than this, the brow hides both eyes. */
        spell = up[2] > 0.45 ? spell + TICK : 0
        expect(spell).toBeLessThan(0.36)
        if (pace > 0) expect(up[2]).toBeGreaterThan(-0.6)
        ticks += 1
        if (Math.abs(side[2]) > 0.6) shown += 1
        const now = animalBody.spine[0]?.roll ?? 0
        const fastest = pace === 0 ? DANCE_ROLL : FASTEST_FACE
        expect(Math.abs(turnBetween(roll, now))).toBeLessThan(
          fastest * TICK * 1.01
        )
        roll = now
      }
    )
    /** On a phone it flies an upright eight, and turns over in every loop. */
    expect(shown / ticks).toBeGreaterThan(width < 800 ? 0.72 : 0.8)
  })
})

describe('feeding', () => {
  const directions = Array.from({ length: 24 }, (_, i) => i * 15)

  /** Feeds from one direction, and watches the head for some seconds. */
  function feedFrom(world: World, way: number, far: number, seconds: number) {
    const { mainAnimal, flight, view } = world
    const { animalBody } = mainAnimal
    const base = world.isFlying ? flight.heading : mainAnimal.heading
    const { x, y } = world.isFlying ? flight : mainAnimal.nose
    const angle = base + (way * Math.PI) / 180
    const clampTo = (v: number, low: number, high: number) =>
      Math.max(low, Math.min(high, v))
    world.feed(
      clampTo(x + Math.cos(angle) * far, 60, view.width - 60),
      clampTo(
        y + Math.sin(angle) * far,
        view.top + 80,
        view.top + view.height - 80
      )
    )
    let turn = 0
    let flip = 0
    let roll = 0
    let last: number[] | null = null
    let lastRoll = world.isFlying ? flight.roll : 0
    let lastHeading = base
    let sinceDance = 0
    for (let time = 0; time < seconds; time += TICK) {
      world.tick(view.top + (world.isFlying ? SPAN.travel : 0))
      const { ahead, up } = animalBody.head.frame
      const now = [...ahead, ...up]
      sinceDance = isDancing(world) ? 0 : sinceDance + TICK
      const isCounted = !world.isFlying || sinceDance > 0.5
      if (last && isCounted && !world.takeJump()) {
        const dot = (from: number) =>
          (last?.[from] ?? 0) * (now[from] ?? 0) +
          (last?.[from + 1] ?? 0) * (now[from + 1] ?? 0) +
          (last?.[from + 2] ?? 0) * (now[from + 2] ?? 0)
        flip = Math.max(
          flip,
          Math.acos(Math.min(1, dot(0))),
          Math.acos(Math.min(1, dot(3)))
        )
        const heading = world.isFlying ? flight.heading : mainAnimal.heading
        turn = Math.max(turn, Math.abs(turnBetween(lastHeading, heading)))
        if (world.isFlying) {
          roll = Math.max(roll, Math.abs(flight.roll - lastRoll))
        }
      }
      last = now
      lastHeading = world.isFlying ? flight.heading : mainAnimal.heading
      lastRoll = world.isFlying ? flight.roll : 0
    }
    return { turn: degrees(turn), flip: degrees(flip), roll: degrees(roll) }
  }

  test.each(
    directions
  )('the dragon turns round to food at %d degrees', (way) => {
    const world = worldAt(AFTER + 2000, 7)
    beatsOf(world, 4, () => AFTER + 2000)
    const { turn, flip, roll } = feedFrom(world, way, 360, 9)
    const mostTurn = degrees(FASTEST_TURN) * TICK
    expect(turn).toBeLessThanOrEqual(mostTurn + 0.01)
    expect(roll).toBeLessThanOrEqual(degrees(FASTEST_FACE) * TICK + 0.01)
    /** In degrees a picture. The most is when he shakes what he caught. */
    expect(flip).toBeLessThan(9.2)
    expect(world.bites).toBe(1)
  })

  test.each(directions)('the koi turns round to food at %d degrees', (way) => {
    const world = worldAt(0, 7)
    beatsOf(world, 3, () => 0)
    const { turn, flip } = feedFrom(world, way, 300, 7)
    expect(turn).toBeLessThan(7)
    expect(flip).toBeLessThan(9)
    expect(world.bites).toBe(1)
  })

  test('food in the fall is eaten on the way up', () => {
    const world = worldAt(inScene(0.12))
    beatsOf(world, 2, () => inScene(0.12))
    const [x, y] = world.mainAnimal.animalBody.head.frame.at
    world.feed(x, y - 30)
    beatsOf(world, 1, () => inScene(0.12))
    expect(world.bites).toBe(1)
  })
})

describe('life', () => {
  test('same seed, same life', () => {
    const lives = [1, 2].map(() => {
      const world = worldAt(0, 9)
      beatsOf(world, 6, (time) => time * 150)
      return world.mainAnimal.animalBody.spine.map(({ x, y }) => [x, y])
    })
    expect(lives[0]).toEqual(lives[1] ?? [])
  })

  test('at rest it never gains or loses speed at a blow', () => {
    const world = worldAt(0)
    beatsOf(world, 2, () => 0)
    let last = Math.hypot(world.facts.vx, world.facts.vy)
    let most = 0
    beatsOf(
      world,
      12,
      () => 0,
      ({ facts }) => {
        const now = Math.hypot(facts.vx, facts.vy)
        most = Math.max(most, Math.abs(now - last))
        last = now
      }
    )
    expect(most).toBeLessThan(32)
  })
})

describe('progress', () => {
  test('it only goes up, and ends at 1', () => {
    const heard: number[] = []
    const stop = onKoiProgress((share) => heard.push(share))
    noteProgress('code')
    noteProgress('shaders', 0.5)
    noteProgress('shaders', 0.2)
    skipProgress()
    stop()
    expect(heard).toEqual(heard.toSorted((a, b) => a - b))
    expect(heard.at(-1)).toBe(1)
  })
})

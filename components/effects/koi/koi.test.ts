import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { growthAt } from './anatomy'
import { Body } from './body'
import { rise, sample, turnBetween } from './numbers'
import { bell, makeDice, Wander } from './random'
import { Ride } from './ride'
import { River } from './river'
import { Room } from './room'
import { LINKS } from './rope/rope'
import { packHead, unpackHead } from './sculpt/file'
import { Trail } from './trail'
import { type Beat, type Stage, TICK, World } from './world'

const SCREEN = { width: 1440, height: 900 }
/** The page holds still here while the scene plays. */
const SPAN = { start: 9940, travel: 5940 }
const AFTER = SPAN.start + SPAN.travel
const FALL = { top: 10_165, bottom: 10_768, left: 317, right: 1123 }
const WORDS = { x: 720, y: 26_360, width: 760, height: 170 }
/** The water ends and the footer begins; its picture starts lower. */
const FLOOR = 26_630
const PICTURE = 27_190
const BOTTOM = 28_240
const inScene = (at: number) => SPAN.start + at * SPAN.travel

const quietStage: Stage = {
  splash: () => undefined,
  puff: () => undefined,
  ink: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

function worldAt(top: number, seed = 4) {
  const world = new World({ ...SCREEN, top }, quietStage, { seed })
  world.river.lay({ width: SCREEN.width, height: 27_000, fall: FALL })
  world.scene.lay({
    ...SCREEN,
    lip: FALL.top - SPAN.start,
    foot: FALL.bottom - SPAN.start,
    climbX: (y) => world.river.climbX(SPAN.start + y),
  })
  world.span = SPAN
  world.ending = WORDS
  world.floor = FLOOR
  world.picture = PICTURE
  world.start()
  return world
}

/** One picture on the screen: a tick, and the scene where the scroll is. */
function show(world: World, top: number) {
  world.tick(top)
  world.showScene(top, TICK)
}

/** Runs a world and notes the beats it goes through. */
function beatsOf(
  world: World,
  seconds: number,
  topAt: (seconds: number) => number,
  until?: Beat
) {
  const beats: Beat[] = [world.beat]
  for (let time = 0; time < seconds; time += TICK) {
    show(world, topAt(time))
    if (beats.at(-1) !== world.beat) beats.push(world.beat)
    if (world.beat === until) break
  }
  return beats
}

function koiBody() {
  const body = new Body(20, { length: 300, skull: 0.22, dragon: 0 }, 0)
  body.place(0, 0, 0, 120, { bend: 0, roll: 0, depth: 0 })
  return body
}

function swim(body: Body, seconds: number, power: number, rate = 1) {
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
    const ride = new Ride([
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
  test('runs faster toward the fall, and rests below it', () => {
    const river = new River()
    river.lay({ width: 1440, height: 27_000, fall: FALL })
    expect(river.speedAt(0)).toBeLessThan(30)
    expect(river.speedAt(9000)).toBeGreaterThan(river.speedAt(4000))
    expect(river.speedAt(FALL.bottom - 5)).toBeGreaterThan(
      river.speedAt(FALL.top + 5)
    )
    expect(river.speedAt(FALL.bottom + 900)).toBeLessThan(5)
  })
})

describe('the story', () => {
  test('at the fall the koi goes down, and the scene follows the scroll', () => {
    const world = worldAt(9000)
    const top = (time: number) => 9000 + time * 600
    expect(beatsOf(world, 13, top, 'fly')).toEqual([
      'swim',
      'plunge',
      'scene',
      'fly',
    ])
    expect(world.dragon.shapes).toHaveLength(4)
  })

  test('the picture stands where the scroll stands, and goes back with it', () => {
    const world = worldAt(inScene(0.4))
    expect(world.beat).toBe('scene')
    for (const at of [0.4, 0.86, 0.3, 0.6]) {
      beatsOf(world, 1.5, () => inScene(at))
      expect(world.at).toBeCloseTo(at, 3)
    }
    const beats = beatsOf(world, 9, (time) => inScene(0.6) - time * 900)
    expect(beats).toEqual(['scene', 'plunge', 'swim'])
  })

  test('the picture never runs ahead of the scroll or against it', () => {
    const world = worldAt(inScene(0.1))
    let last = world.at
    for (let time = 0; time < 5; time += TICK) {
      const top = inScene(0.1 + time * 0.14)
      show(world, top)
      expect(world.at).toBeGreaterThanOrEqual(last)
      expect(world.at).toBeLessThanOrEqual((top - SPAN.start) / SPAN.travel)
      last = world.at
    }
  })

  test('back up from the projects, the flying dragon gives way to the scene', () => {
    const world = worldAt(AFTER + 1500)
    expect(world.beat).toBe('fly')
    beatsOf(world, 2, () => AFTER + 1500)
    const beats = beatsOf(world, 4, () => inScene(0.86))
    expect(beats.slice(-2)).toEqual(['leave', 'scene'])
    expect(world.flight.figure.faded).toBe(0)
  })

  test('a menu link past the fall finds the dragon already flying', () => {
    const world = worldAt(0)
    beatsOf(world, 1, () => 0)
    expect(beatsOf(world, 3, () => AFTER + 3000).at(-1)).toBe('fly')
  })

  test('food in the fall gives the koi a kick', () => {
    const world = worldAt(inScene(0.12))
    beatsOf(world, 1.5, () => inScene(0.12))
    const { x, y } = world.scene.nose
    world.feed(x, y + world.view.top)
    show(world, inScene(0.12))
    expect(world.bites).toBe(1)
    expect(world.scene.kick).toBeGreaterThan(0.5)
  })

  test('it ends in ink at the last words, and comes back on the way up', () => {
    const world = worldAt(24_340)
    const down = (time: number) => Math.min(25_890, 24_340 + time * 700)
    const beats = beatsOf(world, 20, down, 'gone')
    expect(beats.slice(-4)).toEqual(['rush', 'circle', 'dive', 'gone'])
    const up = (time: number) => Math.max(23_940, 25_890 - time * 600)
    expect(beatsOf(world, 8, up, 'fly').slice(0, 2)).toEqual(['gone', 'return'])
  })

  test.each([
    260, 700, 1500,
  ])('at %d px/s the dragon leaves as the footer picture comes in', (pace) => {
    const world = worldAt(23_740)
    const last = BOTTOM - SCREEN.height
    const seconds = (last - 23_740) / pace + 3
    let hasFlown = false
    let seenFor = 0
    for (let time = 0; time < seconds; time += TICK) {
      const top = Math.min(last, 23_740 + time * pace)
      show(world, top)
      hasFlown ||= world.isAir
      if (top + SCREEN.height > PICTURE + 40) seenFor += TICK
      if (seenFor > 1.2) expect(world.beat).toBe('gone')
    }
    expect(hasFlown).toBe(true)
    expect(world.beat).toBe('gone')
  })

  test('a reader who arrives fast and stops at the words sees all of it', () => {
    const world = worldAt(24_340)
    const top = (time: number) => 26_040 - 1700 * Math.exp(-time * 1.6)
    const began = beatsOf(world, 20, top, 'rush')
    expect(began.at(-1)).toBe('rush')
    let seconds = 0
    while (world.beat !== 'gone' && seconds < 12) {
      world.tick(26_040)
      seconds += TICK
    }
    expect(seconds).toBeGreaterThan(4)
    expect(seconds).toBeLessThan(7)
  })

  test('a jump to the very end shows no dragon at all', () => {
    const world = worldAt(4000)
    beatsOf(world, 1, () => 4000)
    const beats = beatsOf(world, 4, () => BOTTOM - SCREEN.height)
    expect(beats.at(-1)).toBe('gone')
    expect(world.flight.y).toBeLessThan(FLOOR)
  })

  test('fish stay above the footer', () => {
    const world = worldAt(25_140)
    beatsOf(world, 3, (time) => Math.min(25_890, 25_140 + time * 500))
    for (let time = 0; time < 14; time += TICK) {
      world.tick(25_890)
      if (time < 4) continue
      for (const { nose } of world.others) {
        expect(nose.y).toBeLessThan(FLOOR + 40)
      }
    }
  })

  test('no part of it ever folds, in flight, in the ending or in the scene', () => {
    const world = worldAt(AFTER + 1500)
    const { rope } = world.dragon
    let worst = 0
    const measure = () => {
      if (!world.isRope || world.beat === 'away') return
      const step = rope.length / (LINKS - 1)
      for (let i = 4; i < LINKS - 12; i += 3) {
        const half = rope.half[i] ?? 0
        const far = Math.max(1, Math.round(half / step))
        const j = Math.min(LINKS - 1, i + far)
        if (Math.max(rope.lost[i] ?? 0, rope.lost[j] ?? 0) > 0.3) continue
        const dot =
          (rope.tangents[i * 3] ?? 0) * (rope.tangents[j * 3] ?? 0) +
          (rope.tangents[i * 3 + 1] ?? 0) * (rope.tangents[j * 3 + 1] ?? 0)
        const turn = Math.acos(Math.max(-1, Math.min(1, dot)))
        const share = half / (far * step)
        worst = Math.max(worst, turn * Math.min(1, share))
      }
    }
    const watch = (seconds: number, topAt: (time: number) => number) => {
      for (let time = 0; time < seconds; time += TICK) {
        show(world, topAt(time))
        measure()
      }
    }
    watch(8, (time) => AFTER + 1500 + time * 260)
    watch(8, () => 25_890)
    expect(world.beat).toBe('gone')
    watch(3, (time) => 25_890 - time * 600)
    watch(12, (time) => inScene(1 - time / 12))
    expect(worst).toBeLessThan(0.8)
  })

  test('over the page it is whole: a head, four legs, nothing lost', () => {
    const world = worldAt(AFTER + 1500)
    let seen = 0
    for (let time = 0; time < 12; time += TICK) {
      show(world, AFTER + 1500 + time * 200)
      if (world.beat !== 'fly') continue
      seen += 1
      expect(world.dragon.shapes).toHaveLength(4)
      expect(world.dragon.shapes.every(({ grown }) => grown === 1)).toBe(true)
      expect(world.dragon.rope.lost.every((lost) => lost === 0)).toBe(true)
      expect(world.dragon.ink.count).toBeGreaterThan(3000)
    }
    expect(seen).toBeGreaterThan(300)
    expect(world.others).toHaveLength(0)
  })

  test('same seed, same life', () => {
    const facts = () => {
      const world = worldAt(3000, 7)
      beatsOf(world, 4, (time) => 3000 + time * 200)
      return world.facts
    }
    expect(facts()).toEqual(facts())
  })

  test('nothing jumps while anyone can see it', () => {
    const world = worldAt(5000)
    let last = world.leader.middle
    let top = 5000
    for (let i = 0; i < 1200; i++) {
      const pace = i % 240 < 40 ? 2600 : 0
      top += pace * TICK
      world.tick(top)
      const { x, y } = world.leader.middle
      const isSeen =
        y > top && y < top + SCREEN.height && last.y > top && last.y < top + 900
      if (isSeen) expect(Math.hypot(x - last.x, y - last.y)).toBeLessThan(30)
      last = { x, y }
    }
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
    const room = new Room()
    const picture = { ...words(700, 0, 300, 400), isPicture: true }
    room.lay(1400, 1000, [words(100, 100, 300, 60), picture])
    expect(room.at(200, 130)).toBe(1)
    expect(room.at(500, 600)).toBe(0)
    expect(room.at(800, 200)).toBeGreaterThan(0)
    expect(room.at(800, 200)).toBeLessThan(0.3)
  })

  test('it flies round a paragraph instead of over it', () => {
    const room = new Room()
    room.lay(1400, 1400, [words(500, 500, 400, 260)])
    const spot = { x: 700, y: 120, heading: Math.PI / 2, speed: 400 }
    let onWords = 0
    for (let time = 0; time < 3; time += TICK) {
      const wish = Math.atan2(1300 - spot.y, 700 - spot.x)
      const aim = room.steer(spot, wish, 3)
      const turn = turnBetween(spot.heading, aim)
      spot.heading += Math.max(-3 * TICK, Math.min(3 * TICK, turn))
      spot.x += Math.cos(spot.heading) * spot.speed * TICK
      spot.y += Math.sin(spot.heading) * spot.speed * TICK
      if (room.at(spot.x, spot.y) === 1) onWords += TICK
    }
    expect(spot.y).toBeGreaterThan(1000)
    expect(onWords).toBeLessThan(0.15)
  })
})

describe('the figure', () => {
  test('koi grow into dragons and stay whole numbers all the way', () => {
    expect(growthAt(0).legs).toBe(0)
    expect(growthAt(1).legs).toBe(1)
    expect(growthAt(1).length).toBeGreaterThan(growthAt(0).length * 3)
    const world = worldAt(AFTER + 900)
    beatsOf(world, 4, () => AFTER + 900)
    for (const { x, y, z, roll } of world.flight.figure.line) {
      expect([x, y, z, roll].every(Number.isFinite)).toBe(true)
    }
    for (const { strands } of world.leader.figure.groups()) {
      for (const { knots } of strands) {
        expect(knots.every(({ x, y }) => Number.isFinite(x + y))).toBe(true)
      }
    }
  })

  test('the baked head opens, and packs back into the same file', async () => {
    const file = await Bun.file('public/pond/head.bin').arrayBuffer()
    const raw = gunzipSync(new Uint8Array(file))
    const head = unpackHead(raw.buffer.slice(raw.byteOffset) as ArrayBuffer)
    expect(head.stages).toHaveLength(5)
    expect(Math.max(...head.triangles)).toBeLessThan(head.kinds.length)
    expect(packHead(head).length).toBe(raw.length)
  })
})

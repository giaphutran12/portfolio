import { describe, expect, test } from 'bun:test'
import { type Coat, halfWidth, Painter } from './anatomy'
import { CORNER_SIZE, Mesh } from './mesh'
import { rise, sample, turnBetween } from './numbers'
import { Spine } from './spine'
import { Swimmer } from './swimmer'

const water = { width: 1440, height: 900 }
const coat: Coat = { light: 0.9, warm: 0.1, patches: 1, seed: 1 }

function swimmerAt(x: number, y: number) {
  const swimmer = new Swimmer({ x, y }, coat, water)
  swimmer.goal = { x: 1200, y: 450 }
  return swimmer
}

function swimFor(swimmer: Swimmer, seconds: number) {
  for (let i = 0; i < seconds * 60; i++) swimmer.swim(1 / 60, null)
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
})

describe('spine', () => {
  test('the tail follows and the body keeps its length', () => {
    const spine = new Spine({ x: 0, y: 0 }, 0, 300)
    for (let i = 0; i < 400; i++) {
      const turn = i / 40
      const head = { x: Math.cos(turn) * 200, y: Math.sin(turn) * 200 }
      spine.follow(head, 300, () => 0)
    }
    let length = 0
    let last = spine.place(0, 0)
    for (let i = 1; i <= 60; i++) {
      const next = spine.place(i * 5, 0)
      length += Math.hypot(next.x - last.x, next.y - last.y)
      last = next
    }
    expect(length).toBeGreaterThan(290)
    expect(length).toBeLessThan(301)
  })
})

describe('swimmer', () => {
  test('swims to its goal', () => {
    const swimmer = swimmerAt(100, 450)
    swimFor(swimmer, 9)
    const { x, y } = swimmer.position
    expect(Math.hypot(x - 1200, y - 450)).toBeLessThan(420)
  })

  test('swims away from a pointer in its way', () => {
    const calm = swimmerAt(500, 450)
    const shy = swimmerAt(500, 450)
    const pointer = { x: 620, y: 452, strength: 1 }
    for (let i = 0; i < 60; i++) {
      calm.swim(1 / 60, null)
      shy.swim(1 / 60, pointer)
    }
    const far = ({ position }: Swimmer) =>
      Math.hypot(position.x - pointer.x, position.y - pointer.y)
    expect(far(shy)).toBeGreaterThan(far(calm))
  })

  test('a dragon is longer and slimmer than the koi it was', () => {
    const swimmer = swimmerAt(100, 450)
    const { length, girth } = swimmer
    swimmer.dragon = 1
    expect(swimmer.length).toBeGreaterThan(length * 4)
    expect(swimmer.girth).toBeLessThan(girth)
  })
})

describe('anatomy', () => {
  test('every stage paints real numbers, from koi to dragon and back', () => {
    const swimmer = swimmerAt(100, 450)
    const mesh = new Mesh()
    const painter = new Painter(mesh)
    for (const dragon of [0, 0.25, 0.5, 0.75, 1, 0.5, 0]) {
      swimmer.dragon = dragon
      swimFor(swimmer, 0.5)
      mesh.clear()
      painter.paint(swimmer.pose())
      const used = mesh.data.subarray(0, mesh.corners * CORNER_SIZE)
      expect(mesh.corners).toBeGreaterThan(500)
      expect(used.every(Number.isFinite)).toBe(true)
    }
  })

  test('the body narrows towards the tail', () => {
    const pose = swimmerAt(100, 450).pose()
    expect(halfWidth(pose, 0.25)).toBeGreaterThan(halfWidth(pose, 0.95) * 2)
  })
})

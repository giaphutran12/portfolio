import { describe, expect, test } from 'bun:test'
import { headAngle } from './head'
import { articulate, limbs, socket } from './limbs'
import { Motion } from './motion'
import { growth, heldPose, type Point, segments, spine } from './spine'

describe('the ascent', () => {
  for (const portrait of [false, true]) {
    const name = portrait ? 'portrait' : 'landscape'
    test(`${name}: arc-spaced growth and an unbroken projection in flight`, () => {
      for (let i = 0; i <= 200; i++) {
        const p = i / 200
        const rings = spine(
          p,
          growth(p),
          17 * p,
          portrait,
          18 * Math.cos(i),
          Math.sin(i)
        )
        expect(rings.length).toBe(segments + 1)
        let distance = 0
        let shortest = Number.POSITIVE_INFINITY
        let longest = 0
        for (let k = 1; k <= segments; k++) {
          const r = rings[k]!
          const a = rings[k - 1]!
          const step = Math.hypot(r.x - a.x, r.y - a.y)
          distance += step
          shortest = Math.min(shortest, step)
          longest = Math.max(longest, step)
        }
        // Perspective changes projected spacing when banking.
        if (p <= 0.75) expect(shortest / longest).toBeGreaterThan(0.82)
        expect(shortest).toBeGreaterThan(0)
        expect(
          rings.every((r, k) => k === 0 || r.station > rings[k - 1]!.station)
        ).toBe(true)
        expect(
          rings.every(
            (r) => r.r > 0 && Math.abs(Math.hypot(r.nx, r.ny) - 1) < 1e-6
          )
        ).toBe(true)
        if (p < 0.66 || p > 0.75) continue
        // FINAL's apparent width varies with distance. Check the two
        // overlapping coils, rather than imposing a flat screen diameter.
        const front = rings.find((r) => r.station >= 5)!
        const back = rings.find((r) => r.station >= 18)!
        expect(front.r / back.r).toBeGreaterThan(1.9)
        expect(front.light / back.light).toBeGreaterThan(5)
        expect(distance / front.r).toBeGreaterThan(54)
        expect(rings.at(-1)!.r).toBeLessThan(0.01 * front.r)
      }
    })
    test(`${name}: four fixed sockets, bounded bends, constant bones and clear talons`, () => {
      const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
      const motion = new Motion()

      let clearance = Number.POSITIVE_INFINITY
      let error = 0
      let bend = Number.POSITIVE_INFINITY
      for (let i = 552; i <= 1000; i += 2) {
        const p = i / 1000
        const g = growth(p)
        motion.update(p, 1 / 60, Math.sin(i), 0)
        const rings = spine(
          p,
          g,
          i * 0.17,
          portrait,
          18 * Math.cos(i),
          Math.sin(i)
        )
        const chains = articulate(rings, g, motion, portrait)
        expect(chains).toHaveLength(4)
        for (const [id, leg] of chains.entries()) {
          const { shoulder, elbow, wrist, upper, lower, spread, size } = leg
          const rest = limbs[id]!
          const pin = socket(rings, rest.socket)
          // Remove the camera scale before comparing bone lengths.
          const scale = leg.size / rest.size
          const radius = rings.find((r) => r.station >= rest.socket)!.r
          expect(distance(shoulder, pin)).toBeLessThan(radius * 1.13)
          error = Math.max(
            error,
            Math.abs(
              distance(shoulder, elbow) -
                scale * Math.hypot(...rest.upper) * upper
            ),
            Math.abs(
              distance(elbow, wrist) - scale * Math.hypot(...rest.lower) * lower
            )
          )
          if (lower) {
            // The trailing hock has the opposite signed bend.
            const a = Math.atan2(elbow.y - shoulder.y, elbow.x - shoulder.x)
            const b = Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x)
            bend = Math.min(bend, Math.sin(a - b) * (id === 3 ? -1 : 1))
          }
          expect(spread).toBeGreaterThan(0)
          expect(leg.claw).toBeGreaterThan(0)
          function checkFoot(point: Point, radius: number) {
            if (point.y < -80 || point.y > (portrait ? 1040 : 630)) return
            for (const ring of rings) {
              // A hanging paw can occlude the return in flight. Check
              // the actual caster plane then, and retain the stricter
              // silhouette clearance throughout the uncoiling and pose.
              const z = g.flight > 0 ? wrist.z - ring.depth : 0
              const d =
                (ring.x - point.x) ** 2 + (ring.y - point.y) ** 2 + z * z
              clearance = Math.min(
                clearance,
                d - (ring.r + radius * size * spread) ** 2
              )
            }
          }
          checkFoot(wrist, 28)
          expect(leg.fingers).toHaveLength(4)
          for (const finger of leg.fingers) {
            checkFoot(finger.knuckle, 19)
            checkFoot(finger.toe, 24)
            checkFoot(finger.tip, 4)
          }
        }
      }
      expect(clearance).toBeGreaterThan(0)
      expect(error).toBeLessThan(1e-6)
      expect(bend).toBeGreaterThan(0.26)
    })
    test(`${name}: upright flight, shadow and trailing full-size paws`, () => {
      const motion = new Motion()
      for (let i = 750; i <= 1000; i++) {
        const p = i / 1000
        const g = growth(p)
        const rings = spine(p, g, i * 0.1, portrait, 0, 0)
        const angle = headAngle(p, g, portrait, Math.cos(i), i * 0.03)
        expect(Math.abs(angle)).toBeLessThan((50 * Math.PI) / 180)
        expect(180 * Math.cos(angle) - 42 * Math.sin(angle)).toBeGreaterThan(0)
        if (p < 0.812) continue
        for (const leg of articulate(rings, g, motion, portrait)) {
          expect(leg.wrist.y).toBeGreaterThan(leg.shoulder.y)
          const roll = Math.atan2(
            leg.wrist.x - leg.shoulder.x,
            leg.wrist.y - leg.shoulder.y
          )
          expect(Math.abs(roll)).toBeLessThan((50 * Math.PI) / 180)
          expect(leg.wrist.z - leg.socket.depth).toBeGreaterThan(leg.socket.r)
          expect(leg.scale / leg.socket.r).toBeGreaterThan(0.006)
        }
      }
    })
    test(`${name}: slips, clears the lip and exits head first`, () => {
      const sample = (p: number) => spine(p, growth(p), 0, portrait, 0, 0)
      const head = (p: number) => sample(p)[0]!.y
      expect(head(0.05)).toBeLessThan(head(0))
      expect(head(0.08)).toBeGreaterThan(head(0.05))
      expect(head(0.14)).toBeLessThan(head(0.08))
      expect(head(0.186)).toBeLessThan(head(0.14))
      const flying = sample(0.89)
      expect(flying[0]!.y).toBeLessThan(0)
      expect(flying.some((r) => r.y > 100)).toBe(true)
      const tail = (p: number) => sample(p).at(-1)!
      expect(tail(0.95).y).toBeGreaterThan(0)
      const headTravel = head(0.89) - head(heldPose)
      const tailTravel = tail(0.89).y - tail(heldPose).y
      const sideTravel =
        flying[0]!.x - sample(heldPose)[0]!.x - tail(0.89).x + tail(heldPose).x
      expect(Math.hypot(sideTravel, headTravel - tailTravel)).toBeGreaterThan(
        200
      )
      expect(sample(1).every((r) => r.y + r.r < 0)).toBe(true)
    })
  }
  test('growth can be scrubbed independently of elapsed time', () => {
    expect(growth(0.19).strike).toBe(1)
    expect(growth(0.217).whisker).toBeGreaterThan(0)
    expect(growth(0.217).horn).toBe(0)
    expect(growth(0.48).horn).toBeGreaterThan(growth(0.48).length)
    expect(growth(0.606).legs[0]).toBeGreaterThan(growth(0.606).legs[3]!)
    expect(growth(0.57).mane).toBe(0)
    expect(growth(0.68).fire).toBeGreaterThan(0)
    expect(growth(heldPose).turn).toBe(1)
    expect(growth(0.24).mask).toBeGreaterThan(0)
    expect(growth(0.38).mask).toBeLessThan(1)
    expect(growth(0.318).length).toBeGreaterThan(0)
    expect(growth(0.555).length).toBeLessThan(1)
    const before = growth(0.325)
    growth(0.95)
    expect(growth(0.325)).toEqual(before)
  })
  test('the pointer settles at the same position at different frame rates', () => {
    function aim(rate: number) {
      const motion = new Motion()
      for (let i = 0; i < rate; i++) motion.update(0, 1 / rate, 1, -1)
      return motion.look.value
    }
    expect(aim(30)).toBeCloseTo(1, 3)
    expect(aim(120)).toBeCloseTo(aim(30), 6)
  })
})

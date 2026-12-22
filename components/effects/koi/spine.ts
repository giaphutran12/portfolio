import { clamp, mix, type Point } from './numbers'

const JOINTS = 64

export interface Placed extends Point {
  /** Unit vector pointing towards the tail. */
  backX: number
  backY: number
}

/** A backbone that trails behind the head, with a swimming wave on top. */
export class Spine {
  length = 1
  private trail: Point[] = []
  private joints: Placed[] = []

  constructor(head: Point, heading: number, length: number) {
    this.length = length
    const gap = length / (JOINTS - 1)
    for (let i = 0; i < JOINTS; i++) {
      const x = head.x - Math.cos(heading) * gap * i
      const y = head.y - Math.sin(heading) * gap * i
      this.trail.push({ x, y })
      this.joints.push({ x, y, backX: 1, backY: 0 })
    }
  }

  /** `sway` gives the sideways offset in pixels at a distance from the head. */
  follow(head: Point, length: number, sway: (distance: number) => number) {
    this.length = length
    const gap = length / (JOINTS - 1)
    let ahead = head
    for (const [index, point] of this.trail.entries()) {
      if (index === 0) {
        point.x = head.x
        point.y = head.y
      } else {
        const dx = point.x - ahead.x
        const dy = point.y - ahead.y
        const distance = Math.hypot(dx, dy) || 1
        point.x = ahead.x + (dx / distance) * gap
        point.y = ahead.y + (dy / distance) * gap
      }
      ahead = point
    }
    this.sway(gap, sway)
  }

  shift(dx: number, dy: number) {
    for (const point of this.trail) {
      point.x += dx
      point.y += dy
    }
  }

  private sway(gap: number, sway: (distance: number) => number) {
    const { trail, joints } = this
    for (const [index, joint] of joints.entries()) {
      const before = trail[Math.max(0, index - 1)] ?? joint
      const after = trail[Math.min(JOINTS - 1, index + 1)] ?? joint
      const here = trail[index] ?? joint
      const dx = after.x - before.x
      const dy = after.y - before.y
      const size = Math.hypot(dx, dy) || 1
      const offset = sway(gap * index)
      joint.x = here.x - (dy / size) * offset
      joint.y = here.y + (dx / size) * offset
    }
    for (const [index, joint] of joints.entries()) {
      const before = joints[Math.max(0, index - 1)] ?? joint
      const after = joints[Math.min(JOINTS - 1, index + 1)] ?? joint
      const dx = after.x - before.x
      const dy = after.y - before.y
      const size = Math.hypot(dx, dy) || 1
      joint.backX = dx / size
      joint.backY = dy / size
    }
  }

  /**
   * The spot `along` pixels behind the nose and `aside` pixels to its right.
   * Ahead of the nose and behind the tail the line simply goes on straight.
   */
  place(along: number, aside: number): Placed {
    const { joints, length } = this
    const place = (clamp(along, 0, length) / length) * (JOINTS - 1)
    const index = Math.min(JOINTS - 2, Math.floor(place))
    const from = joints[index]
    const to = joints[index + 1]
    if (!(from && to)) return { x: 0, y: 0, backX: 1, backY: 0 }

    const rest = place - index
    const backX = mix(from.backX, to.backX, rest)
    const backY = mix(from.backY, to.backY, rest)
    const beyond = along < 0 ? along : Math.max(0, along - length)
    return {
      x: mix(from.x, to.x, rest) + backX * beyond - backY * aside,
      y: mix(from.y, to.y, rest) + backY * beyond + backX * aside,
      backX,
      backY,
    }
  }

  /** How hard the body bends at a spot, signed, in radians per pixel. */
  bend(along: number): number {
    const reach = this.length * 0.04
    const before = this.place(along - reach, 0)
    const after = this.place(along + reach, 0)
    const cross = before.backX * after.backY - before.backY * after.backX
    return Math.asin(clamp(cross, -1, 1)) / (reach * 2)
  }
}

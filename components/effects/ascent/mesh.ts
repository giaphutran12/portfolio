import type { Point } from './spine'
export type Tile = { x: number; y: number; w: number; h: number }
export type Pose = Point & { angle: number; scale: number }
export const solid: Tile = { x: 3, y: 3, w: 1, h: 1 }
export function local(p: Pose, x: number, y: number) {
  const a = p.scale * Math.cos(p.angle)
  const b = p.scale * Math.sin(p.angle)
  return { x: p.x + x * a - y * b, y: p.y + y * a + x * b }
}
export const stride = 7
// Every surface shares a single sheet of ink. Stream one indexed batch in
// painter's order, including the far limbs, body, near limbs and facial rig.
export class Mesh {
  data = new Float32Array(65000 * stride)
  indices = new Uint16Array(380000)
  used = 0
  count = 0
  reset() {
    this.used = 0
    this.count = 0
  }
  point(
    x: number,
    y: number,
    u: number,
    v: number,
    light = 1,
    alpha = 1,
    bank = 0
  ) {
    let i = this.used++ * stride
    const d = this.data
    d[i++] = x
    d[i++] = y
    d[i++] = u
    d[i++] = v
    d[i++] = light
    d[i++] = alpha
    d[i] = bank
  }
  attenuate(first: number, opacity: number) {
    for (let i = first; i < this.used; i++)
      this.data[i * stride + 5]! *= opacity
  }
  quad(i: number, j: number, k: number, l: number) {
    const a = this.indices
    a[this.count++] = i
    a[this.count++] = j
    a[this.count++] = k
    a[this.count++] = k
    a[this.count++] = j
    a[this.count++] = l
  }
  // Affine bones, with an optional hinge at the local origin.
  stamp(
    t: Tile,
    p: Pose,
    x: number,
    y: number,
    w: number,
    h: number,
    angle = 0,
    light = 1,
    alpha = 1
  ) {
    const a = Math.cos(p.angle + angle) * p.scale
    const b = Math.sin(p.angle + angle) * p.scale
    const x0 = p.x + a * x - b * y
    const y0 = p.y + b * x + a * y
    const i = this.used
    this.point(x0, y0, t.x, t.y, light, alpha)
    this.point(x0 + a * w, y0 + b * w, t.x + t.w, t.y, light, alpha)
    this.point(x0 - b * h, y0 + a * h, t.x, t.y + t.h, light, alpha)
    this.point(
      x0 + a * w - b * h,
      y0 + b * w + a * h,
      t.x + t.w,
      t.y + t.h,
      light,
      alpha
    )
    this.quad(i, i + 1, i + 2, i + 3)
  }
}

export type Vec3 = [x: number, y: number, z: number]

export const add = (a: Vec3, b: Vec3, by = 1): Vec3 => [
  a[0] + b[0] * by,
  a[1] + b[1] * by,
  a[2] + b[2] * by,
]

export const take = (a: Vec3, b: Vec3): Vec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
]

export const blend = (a: Vec3, b: Vec3, share: number): Vec3 => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
]

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export const size = (a: Vec3) => Math.hypot(a[0], a[1], a[2])

export const unit = (a: Vec3): Vec3 => {
  const far = size(a) || 1
  return [a[0] / far, a[1] / far, a[2] / far]
}

/** `a` without the part of it that points along `axis`. */
export const across = (a: Vec3, axis: Vec3): Vec3 =>
  unit(add(a, axis, -dot(a, axis)))

/** Turns `a` around a unit axis, in radians. */
export function spin(a: Vec3, axis: Vec3, angle: number): Vec3 {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const side = cross(axis, a)
  const along = dot(axis, a) * (1 - cos)
  return [
    a[0] * cos + side[0] * sin + axis[0] * along,
    a[1] * cos + side[1] * sin + axis[1] * along,
    a[2] * cos + side[2] * sin + axis[2] * along,
  ]
}

/** Three axes at right angles, as the columns of a turn. */
export type Axes = readonly [Vec3, Vec3, Vec3]

/** Out of an axis system: how much of each axis. */
export const into = (axes: Axes, [x, y, z]: Vec3): Vec3 => [
  axes[0][0] * x + axes[1][0] * y + axes[2][0] * z,
  axes[0][1] * x + axes[1][1] * y + axes[2][1] * z,
  axes[0][2] * x + axes[1][2] * y + axes[2][2] * z,
]

/** Into an axis system. */
export const from = (axes: Axes, a: Vec3): Vec3 => [
  dot(axes[0], a),
  dot(axes[1], a),
  dot(axes[2], a),
]

/** Clay: a shape as a distance. Negative inside, zero on the skin. */
export type Vec = readonly [x: number, y: number, z: number]

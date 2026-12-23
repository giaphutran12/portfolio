import type { Tile } from './mesh'

type Paint = number | string | CanvasGradient
const gray = (v: number) => {
  const n = Math.floor(v)
  return `rgb(${n} ${n} ${n})`
}
const paint = (v: Paint) => (typeof v === 'number' ? gray(v) : v)
type Curve = [number, number, number, number, number, number, number, number]
function cubic(a: number, b: number, c: number, d: number, t: number) {
  const s = 1 - t
  return s * s * s * a + 3 * s * t * (s * b + t * c) + t * t * t * d
}
// Only used at mount. Engrave the materials and joints at high resolution,
// then keep the entire sheet resident on the GPU.
export class Ink {
  page = new OffscreenCanvas(2816, 1664)
  c = this.page.getContext('2d', { willReadFrequently: true })!
  private material = 24
  private left = 12
  private top = 808
  private next = 0
  private seed = 733
  constructor() {
    this.c.fillStyle = '#fff'
    this.c.fillRect(0, 0, 12, 12)
  }
  rand = () => {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  tile(w: number, h: number, x: number, y: number, render: () => void): Tile {
    const tall = h > 600
    if (!tall && this.left + w + 8 > this.page.width) {
      this.left = 12
      this.top = this.next
    }
    const t = {
      x: tall ? this.material : this.left,
      y: tall ? 12 : this.top,
      w,
      h,
    }
    if (t.y + h > this.page.height || t.x + w > this.page.width)
      throw new Error('Ink overflow')
    if (tall) this.material += w + 16
    else this.left += w + 16
    this.next = Math.max(this.next, t.y + h + 16)
    const c = this.c
    c.save()
    c.beginPath()
    c.rect(t.x, t.y, w, h)
    c.clip()
    c.translate(t.x - x, t.y - y)
    render()
    c.restore()
    return t
  }
  gradient(x: number, y: number, dx: number, dy: number, ...tones: number[]) {
    const g = this.c.createLinearGradient(x, y, dx, dy)
    for (const [i, v] of tones.entries())
      g.addColorStop(i / (tones.length - 1), gray(v))
    return g
  }
  path(d: string, f: Paint | null, l: Paint = 12, w = 0) {
    const p = new Path2D(d)
    if (f !== null) {
      this.c.fillStyle = paint(f)
      this.c.fill(p)
    }
    if (w) {
      this.c.strokeStyle = paint(l)
      this.c.lineWidth = w
      this.c.stroke(p)
    }
  }
  oval(x: number, y: number, w: number, h: number, f: Paint, angle = 0) {
    const c = this.c
    c.beginPath()
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2)
    c.fillStyle = paint(f)
    c.fill()
  }
  // A pulled brush. Lay down a tapered stream of bristles with broken
  // highlights and dark grooves. Widths are cubic controls for the half-width.
  brush(
    curve: Curve,
    widths: [number, number, number, number],
    light = 1,
    fray = 0.25,
    lines = 36
  ) {
    const c = this.c
    const rand = this.rand
    const [x, y, a, b, d, e, u, v] = curve
    const samples = 42
    const rail: { px: number; py: number; nx: number; ny: number }[] = []
    let nx = 0
    let ny = 0
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const px = cubic(x, a, d, u, t)
      const py = cubic(y, b, e, v, t)
      const dx = cubic(x, a, d, u, t + 0.001) - px
      const dy = cubic(y, b, e, v, t + 0.001) - py
      const len = Math.hypot(dx, dy)
      if (len) {
        nx = -dy / len
        ny = dx / len
      }
      const r = cubic(...widths, t) * (1 + 0.09 * (rand() - 0.5))
      rail.push({ px, py, nx: nx * r, ny: ny * r })
    }
    function stroke(
      start: number,
      end: number,
      z: number,
      size: number,
      tone: number,
      jitter: number
    ) {
      c.beginPath()
      for (const sign of [-1, 1]) {
        for (let j = start; j <= end; j++) {
          const i = sign > 0 ? j : end + start - j
          const r = rail[i]!
          const t = (i - start) / (end - start)
          const offset =
            z +
            sign * size * (size === 1 ? 1 : Math.sin(t * Math.PI) ** 0.65) +
            jitter * (rand() - 0.5)
          c.lineTo(r.px + r.nx * offset, r.py + r.ny * offset)
        }
      }
      c.fillStyle = gray(tone * light)
      c.fill()
    }
    stroke(0, samples, 0, 1, 22, 0.06)
    stroke(0, samples, -0.02, 0.95, 99, 0.075)
    stroke(0, samples, -0.17, 0.72, 211, 0.05)
    stroke(0, samples, -0.23, 0.52, 255, 0.05)
    for (let j = 0; j < lines; j++) {
      const z = (rand() * 2 - 1) * (1 + fray)
      const l = 3 + Math.floor(rand() * (samples - 3))
      const k = Math.floor(rand() * (samples - l + 1))
      const bright = rand() > 0.37 + (z + 0.3) * 0.23
      stroke(
        k,
        k + l,
        z,
        0.012 + rand() ** 3 * 0.08,
        bright ? 208 + rand() * 65 : 13 + rand() * 49,
        0.06
      )
    }
  }
}

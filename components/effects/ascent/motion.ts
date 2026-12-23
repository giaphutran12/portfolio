// Analytic damped springs. Position on the spine comes directly from scroll;
// only the trailing motion can lag. Snap after a seek or a hidden tab.
class Spring {
  value = 0
  private velocity = 0
  constructor(private readonly rate: number) {}
  step(target: number, dt: number) {
    if (!dt) {
      this.value = target
      this.velocity = 0
      return
    }
    const distance = this.value - target
    const drag = 0.7 * this.rate
    const impulse = (this.velocity + drag * distance) / this.rate
    const decay = Math.exp(-drag * dt)
    const c = Math.cos(dt * this.rate)
    const s = Math.sin(dt * this.rate)
    const next = (distance * c + impulse * s) * decay
    this.value = next + target
    this.velocity =
      this.rate * (impulse * c - distance * s) * decay - drag * next
  }
}

export class Motion {
  readonly look = new Spring(12)
  readonly tilt = new Spring(12)
  readonly fins = new Spring(9)
  readonly tail = new Spring(6)
  readonly whiskers = new Spring(5)
  readonly mane = new Spring(8)
  readonly legs = [new Spring(10), new Spring(9), new Spring(8), new Spring(7)]
  time = 0
  private last = 0
  update(p: number, seconds: number, x: number, y: number) {
    const jump = p - this.last
    this.last = p
    const dt = Math.abs(jump) > 0.13 ? 0 : seconds
    this.time += dt
    const wind = dt ? Math.tanh((jump * 2.8) / dt) : 0
    const beat = this.time * 2.64 + 68 * p
    this.look.step(x, dt)
    this.tilt.step(y, dt)
    this.fins.step(0.84 * Math.sin(beat) - wind, dt)
    this.tail.step(0.56 * Math.sin(beat - 2) + 0.62 * wind, dt)
    this.whiskers.step(0.5 * Math.sin(beat * 0.66) + wind - 0.25 * y, dt)
    this.mane.step(0.36 * Math.sin(beat) + wind, dt)
    for (const [i, leg] of this.legs.entries())
      leg.step(0.63 * Math.sin(beat * 0.46 + i * 2) - wind, dt)
  }
}

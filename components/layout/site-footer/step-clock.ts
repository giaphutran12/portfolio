/** Cuts time into even steps, and keeps what is left over for the next call. */
export class StepClock {
  private owedSeconds = 0

  constructor(
    private readonly stepSeconds: number,
    private readonly mostSteps: number
  ) {}

  /** A long pause counts as a short one. */
  pass(seconds: number, step: () => void) {
    const most = this.stepSeconds * this.mostSteps
    this.owedSeconds = Math.min(this.owedSeconds + seconds, most)
    while (this.owedSeconds >= this.stepSeconds) {
      this.owedSeconds -= this.stepSeconds
      step()
    }
  }

  /** How much of the next step has gone by, from 0 to 1. */
  get share() {
    return this.owedSeconds / this.stepSeconds
  }
}

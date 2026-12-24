export interface TailBeat {
  rate: number
  power: number
  waves: number
}

const COUPLING = 22
const FIRMING = 9

interface Cell {
  phase: number
  power: number
  gain: number
}

export class TailRhythm {
  readonly cells: Cell[]

  constructor(count: number, phase: number) {
    this.cells = Array.from({ length: count }, () => ({
      phase,
      power: 0,
      gain: 0,
    }))
  }

  step(seconds: number, { rate, power, waves }: TailBeat) {
    const { cells } = this
    const lag = (waves * 2 * Math.PI) / cells.length
    let before: Cell | undefined
    let oldPhase = 0
    for (const [i, cell] of cells.entries()) {
      const next = cells[i + 1]
      const phase = cell.phase
      let pull = 0
      if (before) pull += Math.sin(oldPhase - phase - lag)
      if (next) pull += Math.sin(next.phase - phase + lag)
      cell.phase = phase + (2 * Math.PI * rate + COUPLING * pull) * seconds
      cell.gain +=
        FIRMING * ((FIRMING / 4) * (power - cell.power) - cell.gain) * seconds
      cell.power += cell.gain * seconds
      before = cell
      oldPhase = phase
    }
  }

  settle(waves: number, power: number) {
    const lag = (waves * 2 * Math.PI) / this.cells.length
    const start = this.cells[0]?.phase ?? 0
    for (const [i, cell] of this.cells.entries()) {
      cell.phase = start - lag * i
      cell.power = power
      cell.gain = 0
    }
  }
}

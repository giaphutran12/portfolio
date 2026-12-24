import type { Flight } from '@/components/effects/koi/flying/flight'
import { lastWordsInWindow } from '@/components/effects/koi/flying/flying-area'
import { FASTEST_TURN } from '@/components/effects/koi/motion/flight-motion'
import { clamp, mix } from '@/components/effects/koi/shared/numbers'
import type { Dice } from '@/components/effects/koi/shared/random'
import { DanceGround, type Floor } from './dance-ground'
import { MOVES, MOVES_ROUND_WORDS, type Move } from './dance-moves'
import { Flow } from './flow'
import { entranceOf, type Phrase, type PhraseWish, phraseOf } from './phrase'
import { costOf } from './phrase-cost'
import { PhraseUnderWay } from './phrase-under-way'
import { DANCE_TURN } from './strokes'

const FALLS = 0.2
const BANKS = 1.42
const JAW = 0.45
const WAYS_TO_TRY = 20
const WHIM = 5
const BORES = 8
const UNWISE = 28
const BRAKES = 8
const SPEEDS_UP = 3

interface Priced {
  phrase: Phrase
  cost: number
  entrance: string | null
}

export class Dance {
  private readonly dice: Dice
  private readonly flow = new Flow()
  private phrase: PhraseUnderWay | null = null
  private isRoundWords = false
  private bankSide = 1

  constructor(dice: Dice) {
    this.dice = dice
  }

  get name(): string {
    return this.phrase?.name ?? ''
  }

  get isOn(): boolean {
    return this.phrase !== null
  }

  stop() {
    this.phrase = null
  }

  shift(along: number) {
    this.phrase?.path.shift(0, along)
  }

  perform(
    seconds: number,
    flight: Flight,
    floor: Floor,
    most = Number.POSITIVE_INFINITY
  ) {
    this.noticeTheWords(floor)
    this.flow.live(seconds, flight, floor)
    if (!this.phrase || this.phrase.isOver(flight.speed * seconds)) {
      this.phrase = this.nextPhrase(flight, floor)
      flight.startPath()
    }
    this.flyOn(this.phrase, seconds, flight, floor, most)
  }

  private flyOn(
    phrase: PhraseUnderWay,
    seconds: number,
    flight: Flight,
    floor: Floor,
    most: number
  ) {
    const { gesture, path } = phrase
    flight.bodyShake.want(gesture === 'shake')
    const planned = phrase.speedPx * this.fallAt(flight, floor)
    const isBraking = planned < flight.speed && planned < most
    const share = flight.follow(seconds, path, {
      speed: Math.min(most, planned),
      eager: isBraking ? BRAKES : SPEEDS_UP,
      jaw: JAW,
      nimble: (DANCE_TURN * 1.3) / FASTEST_TURN,
      roll: this.rollOn(phrase, flight),
      stares: gesture === 'stare',
      whips: gesture === 'whip',
      ...(floor.gaze ? { look: floor.gaze } : {}),
    })
    phrase.ride(share)
  }

  private noticeTheWords(floor: Floor) {
    const isRoundWords = lastWordsInWindow(floor, floor.view) !== null
    if (isRoundWords !== this.isRoundWords) this.stop()
    this.isRoundWords = isRoundWords
  }

  private fallAt({ y }: Flight, { view }: Floor): number {
    const depth = clamp((y - view.top) / view.height)
    return mix(1 - FALLS, 1 + FALLS, depth)
  }

  private rollOn(phrase: PhraseUnderWay, flight: Flight): number {
    const { turnSpeed, heading } = flight
    const across = -Math.cos(heading)
    if (phrase.isCalm && Math.abs(across) > 0.3) {
      this.bankSide = Math.sign(across)
    } else if (phrase.rolled === 0 && Math.abs(turnSpeed) > 1) {
      this.bankSide = Math.sign(turnSpeed)
    }
    return this.bankSide * (BANKS + phrase.rolled * Math.PI * 2)
  }

  private nextPhrase(flight: Flight, floor: Floor): PhraseUnderWay {
    const { dice, flow } = this
    const ground = new DanceGround(floor, flight)
    flow.sense(flight, ground)
    const moves = this.isRoundWords ? MOVES_ROUND_WORDS : MOVES
    const isNew = moves.filter((move) => !flow.didLately(move))
    const wish = { ground, flight, dice }
    const felt = this.bestOf(
      isNew.filter(({ canStart }) => canStart(flow)),
      wish,
      floor
    )
    const isWise = felt && felt.cost < UNWISE
    const best = isWise ? felt : this.bestOf(isNew, wish, floor)
    if (!best) throw new Error('no move is left to choose from')
    flow.remember(best.phrase.move, best.entrance)
    return new PhraseUnderWay(best.phrase, flight)
  }

  private bestOf(
    moves: readonly Move[],
    wish: PhraseWish,
    { emptySpace }: Floor
  ): Priced | null {
    const { dice, flow } = this
    const { sidePull, overKingPx } = flow
    let best: Priced | null = null
    for (const move of moves) {
      const whim = dice() * WHIM + flow.howLatelyDid(move) * BORES
      for (let way = 0; way < WAYS_TO_TRY; way++) {
        const phrase = phraseOf(move, wish)
        const entrance = entranceOf(phrase, wish)
        const cost =
          whim +
          flow.howLatelyCameBy(entrance) * BORES +
          costOf(phrase, wish, {
            emptySpace,
            sidePull,
            overKingPx,
          })
        if (!best || cost < best.cost) best = { phrase, cost, entrance }
      }
    }
    return best
  }
}

import type { Pose } from '@/components/effects/koi/motion/shortest-turn-path'
import type { Dice } from '@/components/effects/koi/shared/random'
import { LAP } from './dance-ground'
import type { Flow } from './flow'
import type { Stroke } from './strokes'

export interface Move {
  name: string
  effort: number
  strokes: readonly Stroke[]
  canStart: (flow: Flow) => boolean
  startAt?: (dice: Dice) => Pose
}

const HALF = Math.PI
const QUARTER = Math.PI / 2
const EIGHTH = Math.PI / 4
const LOBE = 0.55
const LAP_STRAIGHT = 2 * (LOBE * (1 + Math.SQRT2) - LAP)

const LAZY = [0.24, 0.34] as const
const EASY = [0.32, 0.46] as const
const QUICK = [0.48, 0.64] as const
const DASH = [0.68, 0.86] as const
const FULL = [1.1, 1.25] as const
const CREEP = [0.09, 0.13] as const
const FROZEN = [0.012, 0.018] as const

const canPlay = (flow: Flow) => !flow.isTired()
const canCorkscrew = (flow: Flow) => flow.hasRoomAhead() && !flow.isTired()
const canSlingshot = (flow: Flow) => !(flow.isSlow() || flow.isTired())
const canTurnSuddenly = (flow: Flow) => flow.isFast()
const canGlide = (flow: Flow) => !flow.isRested()
const canSkim = (flow: Flow) => flow.isFast() || flow.isHigh()
const canSpring = (flow: Flow) => flow.isRested()
const canShake = (flow: Flow) => flow.isInTheWindow() && !flow.isRested()
const canFreeze = (flow: Flow) => flow.isInTheWindow() && flow.isTired()
const canWhip = (flow: Flow) => !(flow.isSlow() || flow.isTired())
const canChase = (flow: Flow) => flow.isInTheWindow() && flow.isRested()
const canLap = () => true
const canBurst = (flow: Flow) => !flow.isTired()
const canFinish = (flow: Flow) => flow.isTired()

export const MOVES: readonly Move[] = [
  {
    name: 'flip',
    effort: 0.2,
    canStart: canPlay,
    strokes: [
      { ahead: [0.2, 0.9], speed: QUICK },
      { turn: [1.8 * HALF, 2.3 * HALF], radius: [0.42, 0.58], speed: DASH },
      { ahead: [0.9, 1.9], speed: DASH },
    ],
  },
  {
    name: 'double flip',
    effort: 0.45,
    canStart: canPlay,
    strokes: [
      { ahead: [0.2, 0.6], speed: QUICK },
      { turn: [1.9 * HALF, 2.1 * HALF], radius: [0.42, 0.5], speed: DASH },
      { ahead: [0.6, 1.2], speed: DASH },
      { turn: [1.8 * HALF, 2.2 * HALF], radius: [0.42, 0.54], speed: DASH },
      { ahead: [0.6, 1.4], speed: QUICK },
    ],
  },
  {
    name: 'barrel roll',
    effort: 0.2,
    canStart: canPlay,
    strokes: [
      { ahead: [0.9, 1.5], speed: QUICK, rolls: [1, 2] },
      { turn: [-1, -0.5], radius: [1.2, 1.7], speed: QUICK, rolls: [1, 2] },
      { ahead: [0.3, 0.8], speed: EASY },
    ],
  },
  {
    name: 'eight',
    effort: 0.4,
    canStart: canPlay,
    strokes: [
      { ahead: [0.2, 0.7], speed: QUICK },
      { turn: [1.3 * HALF, 1.6 * HALF], radius: [0.45, 0.6], speed: QUICK },
      { ahead: [0.8, 1.3], speed: DASH },
      { turn: [-1.6 * HALF, -1.3 * HALF], radius: [0.45, 0.6], speed: QUICK },
      { ahead: [0.6, 1.4], speed: QUICK },
    ],
  },
  {
    name: 'coil',
    effort: 0.25,
    canStart: canPlay,
    strokes: [
      { turn: [0.8 * HALF, HALF], radius: [0.75, 0.9], speed: QUICK },
      { turn: [0.8 * HALF, 1.1 * HALF], radius: [0.46, 0.6], speed: QUICK },
      { turn: [-1.6, -0.6], radius: [0.6, 1], speed: QUICK },
      { ahead: [0.7, 1.5], speed: EASY },
    ],
  },
  {
    name: 'climb and drop',
    effort: 0.25,
    canStart: canPlay,
    strokes: [
      { climb: [0.92, 1], radius: [0.45, 0.65], speed: QUICK },
      { untilEdge: [0.35, 0.6], speed: EASY },
      { turn: [0.9 * HALF, 1.05 * HALF], radius: [0.42, 0.5], speed: EASY },
      { untilEdge: [0.5, 0.9], speed: DASH },
      { climb: [-0.3, 0.4], radius: [0.45, 0.6], speed: DASH },
      { ahead: [0.5, 1.2], speed: DASH },
    ],
  },
  {
    name: 'through the ring',
    effort: 0.3,
    canStart: canPlay,
    strokes: [
      { turn: [2.2 * HALF, 2.5 * HALF], radius: [0.65, 0.8], speed: DASH },
      { turn: [0.6 * HALF, 0.8 * HALF], radius: [0.42, 0.5], speed: QUICK },
      { ahead: [1.3, 2.2], speed: DASH },
    ],
  },
  {
    name: 'corkscrew',
    effort: 0.25,
    canStart: canCorkscrew,
    strokes: [
      { ahead: [0.2, 0.5], speed: QUICK },
      { untilEdge: [0.4, 1], speed: EASY, rolls: [2, 4] },
      { turn: [0.7 * HALF, 1.1 * HALF], radius: [0.5, 0.7], speed: QUICK },
      { ahead: [1.2, 3], speed: DASH },
    ],
  },
  {
    name: 'slingshot',
    effort: 0.3,
    canStart: canSlingshot,
    strokes: [
      { untilEdge: [-0.2, 0.05], speed: DASH },
      { turn: [0.8 * HALF, 1.15 * HALF], radius: [0.42, 0.6], speed: QUICK },
      { ahead: [1.8, 3.6], speed: DASH },
    ],
  },
  {
    name: 'sudden U-turn',
    effort: 0.15,
    canStart: canTurnSuddenly,
    strokes: [
      { ahead: [0.2, 1.4], speed: DASH },
      { turn: [0.9 * HALF, 1.1 * HALF], radius: [0.3, 0.42], speed: QUICK },
      { ahead: [1.2, 2.8], speed: DASH },
    ],
  },
  {
    name: 'long lazy glide',
    effort: 0,
    canStart: canGlide,
    strokes: [
      { turn: [0.3, 1], radius: [2, 3.2], speed: LAZY },
      { turn: [-0.9, 0.5], radius: [2, 3.4], speed: LAZY },
    ],
  },
  {
    name: 'skim along the bottom',
    effort: 0.2,
    canStart: canSkim,
    strokes: [
      { climb: [-1, -0.8], radius: [0.45, 0.7], speed: QUICK },
      { untilEdge: [0.65, 0.8], speed: DASH },
      { climb: [0, 0], radius: [0.5, 0.6], speed: DASH },
      { untilEdge: [0.4, 1], speed: DASH },
      { climb: [0.7, 1], radius: [0.45, 0.7], speed: QUICK },
      { ahead: [0.5, 1], speed: EASY },
    ],
  },
  {
    name: 'spring out of a coil',
    effort: 0.4,
    canStart: canSpring,
    strokes: [
      { turn: [0.4 * HALF, 0.7 * HALF], radius: [0.6, 0.75], speed: EASY },
      { turn: [0.9 * HALF, 1.4 * HALF], radius: [0.36, 0.44], speed: EASY },
      { ahead: [1.8, 3.2], speed: DASH },
    ],
  },
  {
    name: 'dog shake',
    effort: 0.1,
    canStart: canShake,
    strokes: [
      { climb: [-0.5, 0.5], radius: [0.5, 0.8], speed: EASY },
      { ahead: [0.15, 0.35], speed: LAZY },
      {
        ahead: [0.77, 0.87],
        speed: [0.08, 0.1],
        gesture: 'shake',
        isShow: true,
      },
      { ahead: [0.8, 1.6], speed: QUICK },
    ],
  },
  {
    name: 'freeze and stare',
    effort: 0.1,
    canStart: canFreeze,
    strokes: [
      { climb: [-0.2, 0.3], radius: [0.6, 1], speed: EASY },
      { ahead: [0.3, 0.6], speed: LAZY, gesture: 'stare', isShow: true },
      { ahead: [0.07, 0.11], speed: FROZEN, gesture: 'stare', isShow: true },
      { ahead: [1.6, 3], speed: DASH },
    ],
  },
  {
    name: 'tail whip',
    effort: 0.1,
    canStart: canWhip,
    strokes: [
      { ahead: [0.3, 1.2], speed: QUICK },
      { turn: [0.5 * HALF, 0.9 * HALF], radius: [0.4, 0.55], speed: QUICK },
      { ahead: [1, 1.8], speed: EASY, gesture: 'whip' },
    ],
  },
  {
    name: 'chase his own tail',
    effort: 0.35,
    canStart: canChase,
    strokes: [
      {
        turn: [2.6 * HALF, 3.6 * HALF],
        radius: [0.48, 0.6],
        speed: DASH,
        isShow: true,
      },
      { ahead: [1.4, 2.6], speed: DASH },
    ],
  },
]

const onTheLap = (dice: Dice): Pose =>
  dice() < 0.5 ? { x: 0, y: -LAP, heading: 0 } : { x: 0, y: LAP, heading: HALF }

const throughTheMiddle =
  (away: number) =>
  (dice: Dice): Pose => {
    const heading = (dice() < 0.5 ? 0 : HALF) + 0.45 + 0.5 * dice()
    return {
      x: -Math.cos(heading) * away,
      y: -Math.sin(heading) * away,
      heading,
    }
  }

const underTheWords = (dice: Dice): Pose => {
  const side = dice() < 0.5 ? -1 : 1
  return { x: -0.8 * side, y: LAP, heading: side > 0 ? 0 : HALF }
}

const ahead = (ones: number): Stroke => ({ ahead: [ones, ones], speed: FULL })
const bend = (turn: number, radius: number): Stroke => ({
  turn: [turn, turn],
  radius: [radius, radius],
  speed: FULL,
})

const LAP_ROUND = [
  ahead(LAP_STRAIGHT / 2),
  bend(HALF, LAP),
  ahead(LAP_STRAIGHT),
  bend(HALF, LAP),
  ahead(LAP_STRAIGHT / 2),
]

const ON_TO_THE_MIDDLE = [
  ahead(LAP_STRAIGHT / 2),
  bend(HALF, LAP),
  ahead(LAP_STRAIGHT),
  bend(QUARTER, LAP),
  bend(QUARTER + EIGHTH, LOBE),
  ahead(LOBE),
]

export const MOVES_ROUND_WORDS: readonly Move[] = [
  {
    name: 'laps round the words',
    effort: 0.2,
    canStart: canLap,
    startAt: onTheLap,
    strokes: [...LAP_ROUND, ...LAP_ROUND],
  },
  {
    name: 'one way round and back the other',
    effort: 0.25,
    canStart: canLap,
    startAt: onTheLap,
    strokes: [
      ...ON_TO_THE_MIDDLE,
      ahead(LOBE),
      bend(-(QUARTER + EIGHTH), LOBE),
      bend(-QUARTER, LAP),
      ahead(LAP_STRAIGHT),
      bend(-HALF, LAP),
      ahead(LAP_STRAIGHT / 2),
    ],
  },
  {
    name: 'round, through and through again',
    effort: 0.25,
    canStart: canLap,
    startAt: onTheLap,
    strokes: [
      ...ON_TO_THE_MIDDLE,
      ahead(LOBE),
      bend(-(HALF + QUARTER), LOBE),
      ahead(2 * LOBE),
      bend(QUARTER + EIGHTH, LOBE),
      bend(QUARTER, LAP),
      ahead(LAP_STRAIGHT / 2),
    ],
  },
  {
    name: 'burst through the words',
    effort: 0.3,
    canStart: canBurst,
    startAt: throughTheMiddle(0.9),
    strokes: [{ ahead: [1.6, 1.9], speed: DASH }],
  },
  {
    name: 'corkscrew through the words',
    effort: 0.3,
    canStart: canBurst,
    startAt: throughTheMiddle(1),
    strokes: [{ ahead: [1.8, 2], speed: DASH, rolls: [1, 3] }],
  },
  {
    name: 'shake as a finish',
    effort: -0.6,
    canStart: canFinish,
    startAt: underTheWords,
    strokes: [
      { ahead: [0.3, 0.5], speed: LAZY },
      { ahead: [0.5, 0.65], speed: CREEP, gesture: 'shake' },
      { ahead: [0.3, 0.5], speed: DASH },
    ],
  },
]

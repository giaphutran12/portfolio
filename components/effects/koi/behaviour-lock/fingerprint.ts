import { TICK } from '@/components/effects/koi/shared/clock'

import type { World } from '@/components/effects/koi/world/world'
import type { Screen, Visit } from './page'
import type { Script } from './scripts'

const BODY_SPOTS = [0, 0.1, 0.25, 0.45, 0.7, 1] as const
const TICKS_PER_CHECKPOINT = 60
const TOLERANCE = 0.15
const HAIR_TOLERANCE_PX = 6
const HAIR_IS_REPEATABLE_SECONDS = 10

type BodyPart =
  | 'beat'
  | 'place in the story'
  | 'head'
  | 'body line'
  | 'body roll'
  | 'legs'
  | 'jaw'
  | 'size'
  | 'hair'
  | 'food'
  | 'other koi'
  | 'marks on the water'

type Fingerprint = Record<BodyPart, string>

export interface Checkpoint {
  second: number
  parts: Fingerprint
}

const written = (...values: number[]) =>
  values.map((value) => String(Math.round(value * 10) / 10 || 0)).join(' ')

const hundredths = (value: number) => value * 100

function bodySpots({ mainAnimal }: World) {
  const { spine } = mainAnimal.animalBody
  return BODY_SPOTS.flatMap(
    (share) => spine[Math.round(share * (spine.length - 1))] ?? []
  )
}

function hairTips({ mainAnimal, view }: World): number[] {
  return mainAnimal.animalBody
    .groups()
    .filter(({ strands }) => strands[0]?.isFresh === false)
    .filter((_, i) => i % 3 === 0)
    .flatMap(({ strands }) => {
      const tip = strands[0]?.knots.at(-1)
      return tip ? [Math.round(tip.x), Math.round(tip.y - view.top)] : []
    })
}

function headNumbers({ mainAnimal, view }: World): number[] {
  const { at, ahead, up } = mainAnimal.animalBody.head.frame
  const [x, y, z] = at
  return [x, y - view.top, z, ...ahead.map(hundredths), ...up.map(hundredths)]
}

function legNumbers({ mainAnimal, view: { top } }: World): number[] {
  return mainAnimal.animalBody.shapes.flatMap(({ knee, ankle, toes }) => {
    const [tipX, tipY] = toes[0]?.tip ?? [0, 0]
    const joints = [knee[0], knee[1] - top, ankle[0], ankle[1] - top]
    return [...joints, tipX, tipY - top]
  })
}

function sizeNumbers({ mainAnimal: { animalBody } }: World): number[] {
  const halves = BODY_SPOTS.map((share) => animalBody.halfAt(share))
  return [animalBody.unit, animalBody.head.frame.unit, ...halves]
}

function foodNumbers({ bites, meal, food, view }: World): number[] {
  const drawn = food.flatMap(({ x, y, size }) => [x, y - view.top, size])
  return [bites, meal.foodPieces.length, meal.mouthfuls.length, ...drawn]
}

function fingerprintOf({ world, marks }: Visit, second: number): Fingerprint {
  const { mainAnimal, view, others } = world
  const line = bodySpots(world).flatMap(({ x, y, z }) => [x, y - view.top, z])
  const rolls = bodySpots(world).map(({ roll }) => hundredths(roll))
  const noses = others.flatMap(({ nose }) => [nose.x, nose.y - view.top])
  const hasHair = second <= HAIR_IS_REPEATABLE_SECONDS
  return {
    beat: world.activity,
    'place in the story': written(hundredths(world.storyProgress)),
    head: written(...headNumbers(world)),
    'body line': written(...line),
    'body roll': written(...rolls),
    legs: written(...legNumbers(world)),
    jaw: written(hundredths(mainAnimal.animalBody.head.jaw)),
    size: written(...sizeNumbers(world)),
    hair: hasHair ? written(...hairTips(world)) : '',
    food: written(...foodNumbers(world)),
    'other koi': written(others.length, ...noses),
    'marks on the water': written(marks.splashes, marks.rings, marks.streaks),
  }
}

export function play(script: Script, screen: Screen): Checkpoint[] {
  const visit = script.open(screen)
  const checkpoints: Checkpoint[] = []
  const ticks = script.seconds * TICKS_PER_CHECKPOINT
  for (let tick = 0; tick <= ticks; tick++) {
    script.eachTick?.(visit.world, tick)
    visit.world.tick(script.scrollAt(tick * TICK))
    if (tick % TICKS_PER_CHECKPOINT !== 0) continue
    const second = tick / TICKS_PER_CHECKPOINT
    checkpoints.push({ second, parts: fingerprintOf(visit, second) })
  }
  return checkpoints
}

const LINE_START = '@ second '

export const titleOf = ({ name }: Script, { width, height }: Screen) =>
  `${name}, ${width}x${height}`

export function writeRecording(
  title: string,
  checkpoints: readonly Checkpoint[]
): string {
  const lines = checkpoints.flatMap(({ second, parts }) => [
    `${LINE_START}${second}`,
    ...Object.entries(parts).map(([part, value]) => `${part}: ${value}`),
  ])
  return [`# ${title}`, ...lines].join('\n')
}

function readCheckpoint(checkpoint: string): Checkpoint {
  const [second, ...parts] = checkpoint.trimEnd().split('\n')
  const read = parts.map((line) => {
    const end = line.indexOf(':')
    return [line.slice(0, end), line.slice(end + 1).trim()]
  })
  return {
    second: Number(second),
    parts: Object.fromEntries(read) as Fingerprint,
  }
}

export function readRecordings(file: string): Map<string, Checkpoint[]> {
  const blocks = file.split(/^# /m).slice(1)
  return new Map(
    blocks.map((block) => {
      const [title = '', ...rest] = block.split(`\n${LINE_START}`)
      return [title.trim(), rest.map(readCheckpoint)]
    })
  )
}

function isSame(part: BodyPart, recorded: string, played: string): boolean {
  if (recorded === played) return true
  const tolerance = part === 'hair' ? HAIR_TOLERANCE_PX : TOLERANCE
  const before = recorded.split(' ').map(Number)
  const after = played.split(' ').map(Number)
  return (
    before.length === after.length &&
    before.every(
      (value, i) => Math.abs(value - (after[i] ?? Number.NaN)) <= tolerance
    )
  )
}

function changeBetween(before: Checkpoint, { second, parts }: Checkpoint) {
  const moved = (Object.keys(parts) as BodyPart[]).filter(
    (part) => !isSame(part, before.parts[part] ?? '', parts[part])
  )
  if (moved.length === 0) return null
  const details = moved.map(
    (part) =>
      `  ${part}\n    recorded ${before.parts[part]}\n    played   ${parts[part]}`
  )
  return [`second ${second}: ${moved.join(', ')} moved`, ...details].join('\n')
}

export function firstChange(
  recorded: readonly Checkpoint[],
  played: readonly Checkpoint[]
): string | null {
  for (const [i, checkpoint] of played.entries()) {
    const before = recorded[i]
    if (!before) return `second ${checkpoint.second} was never recorded`
    const change = changeBetween(before, checkpoint)
    if (change) return change
  }
  return recorded.length === played.length
    ? null
    : `${recorded.length} checkpoints recorded, ${played.length} played`
}

import { AnimalBody } from '@/components/effects/koi/body/animal-body'
import { DRAGON } from '@/components/effects/koi/body/growth'
import { Painter } from '@/components/effects/koi/drawing/animal-painter'
import { makeBrush } from '@/components/effects/koi/drawing/brush'
import {
  type Shape,
  unpackShape,
} from '@/components/effects/koi/drawing/packed-shapes'
import {
  FallScene,
  makeDragonRig,
} from '@/components/effects/koi/falling/fall-scene'
import type { DrawnFood } from '@/components/effects/koi/shared/food'
import { type CardCall, openFakeCard } from './fake-card'

export const RECORDING = `${import.meta.dir}/recorded-numbers.txt`
const TICK_SECONDS = 1 / 60
const STORY_MOMENTS = [0, 0.3, 0.6, 0.915]
const WINDOWS = { desktop: [1440, 810], phone: [360, 780] } as const

export const loadShape = async (name: 'head' | 'leg'): Promise<Shape> => {
  const packed = await Bun.file(`public/pond/dragon-${name}.bin`).bytes()
  return unpackShape(Bun.gunzipSync(packed).buffer as ArrayBuffer)
}

function layInFlight(
  body: AnimalBody,
  middle: readonly [number, number],
  seconds: number
) {
  for (const [i, spot] of body.spine.entries()) {
    const behind = (i / (body.spine.length - 1)) * body.length * 0.7
    Object.assign(spot, {
      x: middle[0] - behind + seconds * 30,
      y: middle[1] + Math.sin(behind / (body.unit * 5) + seconds) * body.unit,
      roll: 0.4,
      faded: i / 400,
    })
  }
}

const moveSoftParts = (body: AnimalBody) =>
  body.follow(TICK_SECONDS, {
    heading: 0.1,
    lift: 0,
    jaw: 0.4,
    spread: 0.7,
    steer: 0.1,
    pace: 0.5,
    rush: 0.4,
    wind: 1,
    look: { yaw: 0.2, nod: 0.3 },
  })

const foodAfter = (movedPx: number): DrawnFood[] => [
  { x: 80 + movedPx, y: 200, size: 9, seed: 0.3, kind: 'pearl' },
  { x: 300, y: 150 + movedPx, size: 6, seed: 0.7, kind: 'grain' },
]

type Size = readonly [number, number]
type Moments = Record<string, CardCall[]>

const makeDragon = () => {
  const { fallPath, seats, legs } = makeDragonRig()
  const dragon = new AnimalBody(3.4, 1.12, { legs, seats })
  return { dragon, scene: new FallScene(fallPath, dragon) }
}

function paintStory(
  painter: Painter,
  { dragon, scene }: ReturnType<typeof makeDragon>,
  size: Size,
  story: number
) {
  scene.shot = scene.shotAt(story)
  dragon.settle()
  for (let tick = 0; tick < 20; tick++) {
    scene.pose(story, TICK_SECONDS, { top: 0 })
  }
  painter.record([dragon], true, [])
  painter.draw([dragon], { size, top: 0 }, 1)
}

function paintFlight(painter: Painter, dragon: AnimalBody, size: Size) {
  const [width, height] = size
  const koi = new AnimalBody(7.1, 0.7)
  const animals = [dragon, koi]
  const layBoth = (seconds: number) => {
    layInFlight(dragon, [width * 0.7, height * 0.4], seconds)
    layInFlight(koi, [width * 0.4, height * 0.7], seconds)
  }

  dragon.growth = { ...DRAGON }
  dragon.scale = width / 1100 + 0.2
  layBoth(0)
  for (const body of animals) {
    body.settle()
    for (let tick = 0; tick < 20; tick++) moveSoftParts(body)
  }
  painter.record(animals, true, foodAfter(0))

  layBoth(0.3)
  for (const body of animals) moveSoftParts(body)
  painter.record(animals, false, foodAfter(12))
  painter.draw(animals, { size, top: 40 }, 0.4)
}

export async function paintMoments(): Promise<Moments> {
  const shapes = { head: await loadShape('head'), leg: await loadShape('leg') }
  const painted: Moments = {}

  for (const [name, size] of Object.entries(WINDOWS)) {
    const [width, height] = size
    const { gl, takeCalls } = openFakeCard()
    const painter = new Painter(gl, makeBrush(gl).texture, shapes)
    const rig = makeDragon()
    painter.resize(width, height, 4)
    rig.scene.planCamera(width, height)

    for (const story of STORY_MOMENTS) {
      paintStory(painter, rig, size, story)
      painted[`${name}, story ${story}`] = takeCalls()
    }
    paintFlight(painter, rig.dragon, size)
    painted[`${name}, in flight with a koi and food`] = takeCalls()
  }
  return painted
}

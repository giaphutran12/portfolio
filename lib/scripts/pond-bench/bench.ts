import { TICK } from '@/components/effects/koi/shared/clock'
import { clamp } from '@/components/effects/koi/shared/numbers'
import type { WaterEffects } from '@/components/effects/koi/shared/water-effects'
import { TUNE } from '@/components/effects/koi/swimming/swimming-body'
import { World } from '@/components/effects/koi/world/world'

const quiet: WaterEffects = {
  splash: () => undefined,
  ring: () => undefined,
  streak: () => undefined,
}

const TRACES: Record<string, (seconds: number) => number> = {
  'Page at rest': () => 0,
  'Slow scroll': (t) => 180 * t,
  'Fast flicks': (t) => {
    const flick = Math.floor(t / 1.2)
    return 900 * (flick + 1 - Math.exp(-(t % 1.2) * 5))
  },
  'Up and down': (t) => 1200 * Math.sin(t * 1.6),
  'Long throw': (t) => 9000 * (1 - Math.exp(-t * 1.2)),
}

const START = 4000
const canvas = document.querySelector('canvas') as HTMLCanvasElement
const pen = canvas.getContext('2d') as CanvasRenderingContext2D
const panel = document.querySelector('#panel') as HTMLElement
const readout = document.querySelector('#readout') as HTMLElement

let world = makeWorld(false)
let trace = TRACES['Page at rest'] ?? (() => 0)
let time = 0
let isPlain = false
let hasArrows = true
let way: [number, number][] = []
const tail: { t: number; aside: number }[] = []

function makeWorld(isDragon: boolean) {
  const view = { width: innerWidth, height: innerHeight, top: START }
  const next = new World(view, quiet, { seed: 4, most: 0 })
  const start = isDragon ? 1000 : 90_000
  next.river.lay({
    width: view.width,
    height: 100_000,
    fall: { top: start, bottom: start + 700 },
  })
  next.fallScene.planCamera(view.width, view.height)
  next.fallStretch = { start, travel: 2000 }
  next.start(START)
  return next
}

function slider(
  name: string,
  [low, high]: readonly [number, number],
  value: number,
  change: (value: number) => void
) {
  const label = document.createElement('label')
  const input = document.createElement('input')
  const shown = document.createElement('output')
  Object.assign(input, {
    type: 'range',
    min: String(low),
    max: String(high),
    step: String((high - low) / 200),
    value: String(value),
  })
  shown.value = value.toPrecision(3)
  input.addEventListener('input', () => {
    change(Number(input.value))
    shown.value = Number(input.value).toPrecision(3)
  })
  label.append(name, input, shown)
  panel.append(label)
}

function button(name: string, press: () => void) {
  const element = document.createElement('button')
  element.textContent = name
  element.addEventListener('click', press)
  panel.append(element)
}

const restart = (isDragon: boolean) => {
  world = makeWorld(isDragon)
  time = 0
  way = []
}

button('Koi', () => restart(false))
button('Dragon', () => restart(true))
for (const [name, run] of Object.entries(TRACES)) {
  button(name, () => {
    trace = run
    time = 0
  })
}
button('Plain line', () => {
  isPlain = !isPlain
})
button('Arrows', () => {
  hasArrows = !hasArrows
})
for (const [name, range] of [
  ['swing', [0.02, 0.16]],
  ['flank', [0, 0.8]],
  ['chest', [0, 2]],
  ['fin', [0, 20]],
  ['along', [0, 0.004]],
  ['calm', [0, 6]],
  ['strength', [9000, 600_000]],
] as const) {
  slider(name, range, TUNE[name], (value) => {
    TUNE[name] = value
    world.mainAnimal.swimmingBody.reshape(world.mainAnimal.swimmingBody.build)
  })
}
canvas.addEventListener('pointerup', ({ clientX, clientY }) => {
  world.feed(clientX, clientY + world.view.top)
})

function strokeLine(points: readonly (readonly [number, number])[]) {
  pen.beginPath()
  for (const [x, y] of points) pen.lineTo(x, y)
  pen.stroke()
}

function drawSpine(top: number) {
  const { mainAnimal, isFlying, flight } = world
  const spots = isFlying
    ? flight.animalBody.spine
    : mainAnimal.swimmingBody.links
  const girth = isFlying ? 46 : mainAnimal.length * 0.115

  pen.lineCap = 'round'
  pen.strokeStyle = '#f0e8da'
  for (const [i, spot] of spots.entries()) {
    const next = spots[i + 1]
    if (!next) break
    const share = i / spots.length
    const slim = Math.sin(clamp(0.18 + share * 0.86) * Math.PI) ** 0.8
    pen.lineWidth = isPlain ? 3 : Math.max(2, girth * 2 * slim)
    strokeLine([
      [spot.x, spot.y - top],
      [next.x, next.y - top],
    ])
  }
}

function drawPulls(top: number) {
  pen.strokeStyle = '#d0402a'
  pen.lineWidth = 1.5
  for (const { x, y, fx, fy } of world.mainAnimal.swimmingBody.pulls) {
    strokeLine([
      [x, y - top],
      [x + fx * 0.05, y - top + fy * 0.05],
    ])
  }
}

function noteTail(speed: number) {
  const { mainAnimal, facts } = world
  const last = mainAnimal.swimmingBody.links.at(-1)
  const { middle } = mainAnimal
  if (last && speed > 5) {
    const aside =
      ((last.x - middle.x) * -facts.vy + (last.y - middle.y) * facts.vx) / speed
    tail.push({ t: time, aside })
  }
  while (tail[0] && tail[0].t < time - 1.5) tail.shift()
}

function tailSweep() {
  const sides = tail.map(({ aside }) => aside)
  return Math.max(0, ...sides) - Math.min(0, ...sides)
}

function measure() {
  const { mainAnimal, facts, isFlying } = world
  const speed = Math.hypot(facts.vx, facts.vy)
  if (isFlying) return `dragon ${speed.toFixed(0)} px/s`

  noteTail(speed)
  const sweep = tailSweep()
  const { rate } = mainAnimal.beatNow
  return [
    `${speed.toFixed(0)} px/s`,
    `${(speed / mainAnimal.length).toFixed(2)} lengths a second`,
    `beat ${rate.toFixed(2)} Hz`,
    `tail sweep ${(sweep / mainAnimal.length).toFixed(2)} of its length`,
    `Strouhal ${((rate * sweep) / Math.max(speed, 1)).toFixed(2)}`,
  ].join('   ')
}

let last = performance.now()
let owed = 0

function tick() {
  time += TICK
  world.tick(START + trace(time))
  const { x, y } = world.facts
  way.push([x, y])
  if (way.length > 1400) way.shift()
}

function catchUp(now: number) {
  owed = Math.min(owed + (now - last) / 1000, TICK * 5)
  last = now
  while (owed >= TICK) {
    owed -= TICK
    tick()
  }
}

function clearCanvas() {
  const ratio = devicePixelRatio
  canvas.width = innerWidth * ratio
  canvas.height = innerHeight * ratio
  pen.scale(ratio, ratio)
  pen.fillStyle = '#0a0a08'
  pen.fillRect(0, 0, innerWidth, innerHeight)
}

function drawWay(top: number) {
  pen.strokeStyle = 'rgb(200 169 126 / 0.55)'
  pen.lineWidth = 1.5
  strokeLine(way.map(([x, y]) => [x, y - top] as const))
}

function drawFood(top: number) {
  for (const { x, y, isEaten } of world.foodPieces) {
    if (isEaten) continue
    pen.fillStyle = '#d0402a'
    pen.fillRect(x - 3, y - top - 3, 6, 6)
  }
}

function frame(now: number) {
  requestAnimationFrame(frame)
  catchUp(now)

  const { top } = world.view
  clearCanvas()
  drawWay(top)
  drawFood(top)
  drawSpine(top)
  if (hasArrows && !world.isFlying) drawPulls(top)
  readout.textContent = `${world.activity}   ${measure()}`
}
requestAnimationFrame(frame)

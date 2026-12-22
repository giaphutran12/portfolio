import s from './scenes.module.css'

const COLUMNS = 48
const ROWS = 38
const GAP = 24
const STAGES = 5
const KEPT = 50

/** Same shuffle on every render, so the server and the browser agree. */
function shuffledDots(): string[] {
  const dots = Array.from({ length: COLUMNS * ROWS }, (_, index) => {
    const x = ((index % COLUMNS) + 0.5) * GAP
    const y = (Math.floor(index / COLUMNS) + 0.5) * GAP
    return `M${x} ${y}h0`
  })
  let seed = 7
  for (let last = dots.length - 1; last > 0; last--) {
    seed = (seed * 16807) % 2147483647
    const pick = seed % (last + 1)
    const moved = dots[last] as string
    dots[last] = dots[pick] as string
    dots[pick] = moved
  }
  return dots
}

const dots = shuffledDots()
const kept = dots.slice(0, KEPT).join('')
const dropped = Array.from({ length: STAGES }, (_, stage) => ({
  stage,
  path: dots
    .slice(KEPT)
    .filter((_, index) => index % STAGES === stage)
    .join(''),
}))

/** A crowd that thins out in five steps, until 50 are left. */
export function TweetCrowd() {
  return (
    <svg
      className={s.crowd}
      viewBox={`0 0 ${COLUMNS * GAP} ${ROWS * GAP}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {dropped.map(({ stage, path }) => (
        <path key={stage} className={s.dropped} data-stage={stage} d={path} />
      ))}
      <path className={s.kept} d={kept} />
    </svg>
  )
}

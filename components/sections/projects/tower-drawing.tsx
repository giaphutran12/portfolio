import s from './tower-drawing.module.css'

const SOURCES = [
  { label: 'Linear', y: 80 },
  { label: 'Slack', y: 193 },
  { label: 'Email', y: 307 },
  { label: 'Calendar', y: 420 },
] as const

const STRANDS = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5] as const
const KNOT = { x: 560, y: 250 }

function strandPath(sourceY: number, strand: number): string {
  const startY = sourceY + strand * 5
  const middleY = sourceY + (KNOT.y - sourceY) * 0.35 - strand * 11
  const endY = 250 + strand * 7 + (sourceY - 250) * 0.06
  return [
    `M200 ${startY}`,
    `C300 ${startY} 330 ${middleY} 400 ${middleY}`,
    `S500 ${KNOT.y + strand * 0.8} ${KNOT.x} ${KNOT.y + strand * 0.8}`,
    `S690 ${endY} 830 ${endY}`,
  ].join(' ')
}

export function TowerDrawing() {
  return (
    <svg
      className={s.drawing}
      viewBox="0 0 800 500"
      role="img"
      aria-label="Drawing: Linear, Slack, email and calendar run together into one app, Tower"
    >
      <g className={s.strands}>
        {SOURCES.flatMap(({ label, y }) =>
          STRANDS.map((strand) => (
            <path key={`${label}${strand}`} d={strandPath(y, strand)} />
          ))
        )}
      </g>
      <circle className={s.knot} cx={KNOT.x} cy={KNOT.y} r="7" />
      <g className={s.labels}>
        {SOURCES.map(({ label, y }) => (
          <text key={label} x="172" y={y + 10} textAnchor="end">
            {label}
          </text>
        ))}
      </g>
      <text className={s.tower} x="684" y="176">
        Tower
      </text>
    </svg>
  )
}

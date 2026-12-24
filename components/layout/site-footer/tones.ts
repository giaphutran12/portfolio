import type { Color, Tones } from './gl'
import { mix } from './numbers'

/** Dark and light of the drawings in the dark, the blue hour and the gold. */
const TONES: Record<'black' | 'night' | 'gold', Tones> = {
  black: { ink: [0.12, 0.1, 0.07], paper: [0.88, 0.85, 0.8] },
  night: { ink: [0.08, 0.1, 0.12], paper: [0.86, 0.86, 0.84] },
  gold: { ink: [0.12, 0.07, 0.01], paper: [0.92, 0.87, 0.78] },
}

const blend = (a: Color, b: Color, share: number): Color => [
  mix(a[0], b[0], share),
  mix(a[1], b[1], share),
  mix(a[2], b[2], share),
]

/** The colours of the picture right now, while one shade fades into the next. */
export function tonesOf(picture: Element): Tones {
  let { ink, paper } = TONES.black
  for (const shade of ['night', 'gold'] as const) {
    const layer = picture.querySelector(`[data-shade="${shade}"]`)
    if (!layer) continue
    const { display, opacity } = getComputedStyle(layer)
    const share = display === 'none' ? 0 : Number(opacity)
    ink = blend(ink, TONES[shade].ink, share)
    paper = blend(paper, TONES[shade].paper, share)
  }
  return { ink, paper }
}

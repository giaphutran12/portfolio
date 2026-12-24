import { type Shape, shapeNow } from './screen'

const SCENES = [
  {
    file: 'chess',
    alt: 'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, thinks over a game of chess by the light of an oil lamp. The chair across from him is empty.',
  },
  {
    file: 'parley',
    alt: 'An engraving: Baldwin IV in white and Saladin in black meet alone on horseback in front of the dark castle of Kerak. One window is lit.',
  },
  {
    file: 'around',
    alt: 'An engraving: Saladin, in a long black cloak, walks around a cross carved into the stone floor. Petals fall on it and stay.',
  },
  {
    file: 'upright',
    alt: 'An engraving: Saladin sets a fallen cross upright again on a small table and lets go of it.',
  },
  {
    file: 'baldwin',
    alt: 'An engraving: Baldwin IV, the leper king of Jerusalem, in a silver mask and a white hood, raises his open hand from the saddle. A knight behind him carries the flag.',
  },
] as const

/** As a day breaks: the dark, the blue hour, the gold. */
export const SHADES = ['black', 'night', 'gold'] as const

const NEXT_VISIT_KEY = 'footer-scene'

export const after = (scene: number) => (scene + 1) % SCENES.length

export const before = (scene: number) =>
  (scene + SCENES.length - 1) % SCENES.length

export const sceneAt = (scene: number) => SCENES[scene] ?? SCENES[0]

export const urlOf = (
  scene: number,
  shade: (typeof SHADES)[number],
  shape: Shape
) =>
  `/footer/${sceneAt(scene).file}-${shade}${shape === 'tall' ? '-tall' : ''}.avif`

/** Waits until every shade of a scene can be painted, also from the cache. */
export const decodeDrawings = (scene: number) => {
  const shape = shapeNow()
  return Promise.all(
    SHADES.map((shade) => {
      const picture = new Image()
      picture.src = urlOf(scene, shade, shape)
      return picture.decode()
    })
  )
}

/** A first visit opens on the chess game, a later one on the scene after the last. */
export function firstScene(): number {
  try {
    const saved = Number(localStorage.getItem(NEXT_VISIT_KEY))
    return Number.isInteger(saved) && saved >= 0 && saved < SCENES.length
      ? saved
      : 0
  } catch {
    return 0
  }
}

export function rememberNext(scene: number) {
  try {
    localStorage.setItem(NEXT_VISIT_KEY, String(after(scene)))
  } catch {
    console.info(
      'footer: storage is closed, every visit opens on the chess game'
    )
  }
}

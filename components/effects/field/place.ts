import { journey } from '@/lib/climb'
import { clamp } from '@/utils/math'
import type { FieldSize } from './messages'

const HERO_SCREENS = 0.05
/** Smoke and lines are gone after this many screens more. */
const FADE_SCREENS = 1.05
/** Past this many screens the water lies over the page, not under it. */
const OVER_AFTER_SCREENS = 0.7
const MOST_PIXEL_RATIO = 1.5

/** The waterfall is water already, and the footer has a picture of its own. */
const HAVE_THEIR_OWN = ['footer', '[data-falls]']

/** The page can also be shown with water from the very top: `?back=water`. */
const isOnlyWater = () =>
  new URLSearchParams(window.location.search).get('back') === 'water'

const screensFromHero = () => journey() / window.innerHeight

/** 0 at the hero, 1 where the smoke has become mist and gone. */
export function leavingShare() {
  if (isOnlyWater()) return 1
  return clamp(0, (screensFromHero() - HERO_SCREENS) / FADE_SCREENS, 1)
}

/** Without real graphics the lines fade as a whole. */
export const plainOpacity = () => Math.max(0, 1 - leavingShare() * 1.6)

export const isOverThePage = () => screensFromHero() > OVER_AFTER_SCREENS

function fillsTheMiddle(name: string) {
  const box = document.querySelector(name)?.getBoundingClientRect()
  if (!box) return false
  const { innerHeight } = window
  return box.top <= innerHeight * 0.4 && box.bottom >= innerHeight * 0.6
}

export const isElsewhere = () => HAVE_THEIR_OWN.some(fillsTheMiddle)

export function sizeOf(layer: HTMLElement): FieldSize {
  const bar = getComputedStyle(layer).getPropertyValue('--bar-height')
  return {
    width: layer.clientWidth,
    height: layer.clientHeight,
    ratio: Math.min(window.devicePixelRatio, MOST_PIXEL_RATIO),
    bar: Number.parseFloat(bar) || 0,
  }
}

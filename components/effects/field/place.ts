import { journey } from '@/lib/climb'
import { clamp } from '@/utils/math'
import type { FieldSize } from './messages'

const HERO_SCREENS = 0.05
const FADE_SCREENS = 1.05
const OVER_AFTER_SCREENS = 0.7
const MOST_PIXEL_RATIO = 1.5

export const isOnlyWater = () =>
  new URLSearchParams(window.location.search).get('back') === 'water'

const screensFromHero = () => journey() / window.innerHeight

export function leavingShare() {
  if (isOnlyWater()) return 1
  return clamp(0, (screensFromHero() - HERO_SCREENS) / FADE_SCREENS, 1)
}

export const plainOpacity = () => Math.max(0, 1 - leavingShare() * 1.6)

export const isOverThePage = () => screensFromHero() > OVER_AFTER_SCREENS

function fillsTheMiddle(name: string) {
  const box = document.querySelector(name)?.getBoundingClientRect()
  if (!box) return false
  const { innerHeight } = window
  return box.top <= innerHeight * 0.4 && box.bottom >= innerHeight * 0.6
}

export const isElsewhere = () => ['footer', '[data-falls]'].some(fillsTheMiddle)

export function sizeOf(layer: HTMLElement): FieldSize {
  const bar = getComputedStyle(layer).getPropertyValue('--bar-height')
  return {
    width: layer.clientWidth,
    height: layer.clientHeight,
    ratio: Math.min(window.devicePixelRatio, MOST_PIXEL_RATIO),
    bar: Number.parseFloat(bar) || 0,
  }
}

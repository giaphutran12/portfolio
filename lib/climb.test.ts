import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register({ url: 'http://localhost/' })

import { afterAll, beforeEach, describe, expect, test } from 'bun:test'
import {
  aheadOf,
  beginningOf,
  beginOf,
  isClimbing,
  journey,
  LEFT_BELOW,
  readPlace,
  scrollAt,
  topFor,
  wayTo,
} from './climb'
import {
  CAN_CLIMB,
  CLIMB_START,
  CLIMB_TAKEN,
  KEEPS_STILL,
  LEFT_AT,
} from './climb-start'

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

const root = document.documentElement
const WINDOW = 900
const BAR = 68

/** A page in blocks, in the order it is told. A climbing page stacks them up. */
let heights: Record<string, number> = {}
const pageHeight = () => Object.values(heights).reduce((a, b) => a + b, 0)

function topOf(name: string): number {
  const names: string[] = Object.keys(heights)
  const before = names
    .slice(0, names.indexOf(name))
    .reduce((sum, each) => sum + (heights[each] ?? 0), 0)
  const height = heights[name] ?? 0
  return isClimbing() ? pageHeight() - before - height : before
}

function buildPage() {
  heights = { hero: 900, about: 800, fall: 900, jobs: 2400, footer: 850 }
  document.body.innerHTML =
    '<main id="main-content"><section id="hero"></section><section id="about"></section><section id="fall"></section><section id="jobs"></section></main><footer id="footer"></footer>'
  for (const name of Object.keys(heights)) {
    const element = document.getElementById(name)
    if (!element) throw new Error(`no ${name}`)
    element.getBoundingClientRect = () => {
      const top = topOf(name) - window.scrollY
      return new DOMRect(0, top, 1500, heights[name] ?? 0)
    }
  }
}

Object.defineProperty(root, 'scrollHeight', { get: pageHeight })
window.innerHeight = WINDOW
window.scrollTo = ((to: ScrollToOptions) => {
  const most = pageHeight() - WINDOW
  const top = Math.min(most, Math.max(0, to.top ?? 0))
  Object.defineProperty(window, 'scrollY', { value: top, configurable: true })
}) as typeof window.scrollTo

function visitWith(matching: readonly string[], type = 'navigate') {
  performance.getEntriesByType = (() => [
    { type },
  ]) as unknown as typeof performance.getEntriesByType
  window.matchMedia = ((query: string) => ({
    matches: matching.includes(query),
  })) as typeof window.matchMedia
  // biome-ignore lint/security/noGlobalEval: a page runs this text as a script too
  window.eval(CLIMB_START)
}

beforeEach(() => {
  sessionStorage.clear()
  for (const name of ['climb', 'climbStart']) delete root.dataset[name]
  root.style.setProperty('--bar-height', `${BAR}px`)
  history.replaceState(null, '', '/')
  buildPage()
  window.scrollTo({ top: 0 })
})

describe('the switch', () => {
  test('a mouse or a trackpad climbs, from the hero at the bottom', () => {
    visitWith([CAN_CLIMB])
    expect(isClimbing()).toBe(true)
    expect(window.scrollY).toBe(pageHeight() - WINDOW)
    expect(journey()).toBe(0)
  })

  test('a finger, or reduced motion, runs down as ever', () => {
    for (const visitor of [[], [CAN_CLIMB, KEEPS_STILL]]) {
      visitWith(visitor)
      expect(isClimbing()).toBe(false)
      expect(window.scrollY).toBe(0)
      expect(journey()).toBe(0)
    }
  })

  test('opens at the section in the address, where the menu goes too', () => {
    for (const name of ['about', 'jobs']) {
      const section = document.getElementById(name)
      if (section) section.style.paddingBottom = '100px'
      history.replaceState(null, '', `/#${name}`)
      visitWith([CAN_CLIMB])
      expect(section && beginningOf(section)).toBeCloseTo(window.scrollY)
    }
  })

  test('a quick page is in its place when it is taken over', () => {
    visitWith([CAN_CLIMB])
    window.scrollTo({ top: 0 })
    document.dispatchEvent(new Event(CLIMB_TAKEN))
    expect(journey()).toBe(0)
    expect(root.dataset.climbStart).toBe('taken')
  })

  test('a reader who has moved already is left alone', () => {
    visitWith([CAN_CLIMB])
    root.dataset.climbStart = 'free'
    window.scrollTo({ top: 1500 })
    document.dispatchEvent(new Event(CLIMB_TAKEN))
    expect(window.scrollY).toBe(1500)
  })

  test('opens where the reader was before a reload', () => {
    const place = { part: 3, share: 0.25 }
    sessionStorage.setItem(LEFT_AT, JSON.stringify(place))
    visitWith([CAN_CLIMB], 'reload')
    expect(readPlace()).toEqual(place)
  })

  test('a new visit opens on the hero, wherever the last one ended', () => {
    sessionStorage.setItem(LEFT_AT, JSON.stringify({ part: 3, share: 0.25 }))
    visitWith([CAN_CLIMB], 'navigate')
    expect(journey()).toBe(0)
  })
})

describe('the journey', () => {
  test('starts at the hero and grows, whichever way the page goes', () => {
    const page = 10_000
    expect(wayTo(false, { page, window: 900, top: 700 })).toBe(700)
    expect(wayTo(true, { page, window: 900, top: 9100 })).toBe(0)
    expect(wayTo(true, { page, window: 900, top: 8400 })).toBe(700)
    expect(wayTo(true, { page, window: 900, top: 0 })).toBe(9100)
  })

  test('a scroll and its way belong together', () => {
    for (const climb of ['yes', 'no']) {
      root.dataset.climb = climb
      window.scrollTo({ top: scrollAt(1234) })
      expect(journey()).toBe(1234)
      expect(scrollAt(Number.POSITIVE_INFINITY)).toBe(
        climb === 'yes' ? 0 : pageHeight() - WINDOW
      )
    }
  })

  test('what comes next is ahead', () => {
    const next = { top: -300, bottom: -100 }
    expect(aheadOf(next)).toBe(-300)
    root.dataset.climb = 'yes'
    expect(aheadOf(next)).toBe(1000)
  })
})

describe('where a section begins', () => {
  const screen = { window: WINDOW, bar: BAR }

  test('one that fits has all its words under the bar', () => {
    const top = beginOf(
      { top: 5000, bottom: 5800, above: 60, below: 40 },
      screen
    )
    expect(5060 - top).toBeGreaterThanOrEqual(BAR)
    expect(5760 - top).toBeLessThanOrEqual(WINDOW)
  })

  test('a tall one is met at its lower edge, without the empty room there', () => {
    const tall = { top: 5000, bottom: 8000, above: 100, below: 100 }
    expect(beginOf(tall, screen)).toBe(7900 + LEFT_BELOW - WINDOW)
    expect(beginOf({ ...tall, below: 0 }, screen)).toBe(8000 - WINDOW)
  })

  test('a bare mark is met from below as well', () => {
    const mark = { top: 5000, bottom: 5000, above: 0, below: 0 }
    expect(beginOf(mark, screen)).toBe(5000 - WINDOW)
  })
})

describe('a page that grows', () => {
  test('keeps the hero in the window when the fall opens far above it', () => {
    visitWith([CAN_CLIMB])
    const place = readPlace()
    heights.fall = 8100
    window.scrollTo({ top: (place && topFor(place)) ?? 0 })
    expect(journey()).toBe(0)
  })

  test('keeps the same words when something below them grows', () => {
    visitWith([CAN_CLIMB])
    window.scrollTo({ top: 1500 })
    const jobs = () =>
      document.getElementById('jobs')?.getBoundingClientRect().top
    const before = jobs()
    const place = readPlace()
    heights.about = 1300
    window.scrollTo({ top: (place && topFor(place)) ?? 0 })
    expect(jobs()).toBeCloseTo(before ?? 0)
  })
})

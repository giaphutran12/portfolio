import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register()
;(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true

import { afterAll, afterEach, describe, expect, mock, test } from 'bun:test'
import { act, cleanup, render } from '@testing-library/react'
import { person } from '@/lib/content/portfolio'
import { SiteFooter } from './index'

afterEach(cleanup)
afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('SiteFooter', () => {
  test('links to every place Edward can be reached', () => {
    const view = render(<SiteFooter />)
    const hrefOf = (name: string) =>
      view.getByRole('link', { name }).getAttribute('href')
    expect(hrefOf('Email')).toBe(`mailto:${person.email}`)
    expect(hrefOf('GitHub')).toBe(person.github)
    expect(hrefOf('LinkedIn')).toBe(person.linkedin)
    expect(hrefOf('YouTube')).toBe(person.youtube)
  })

  test('describes the scene once, in one short text', () => {
    const view = render(<SiteFooter />)
    const scene = view.getByRole('img')
    expect(scene.getAttribute('aria-label')?.length).toBeLessThan(130)
    expect(scene.textContent).toBe('')
  })

  test('walks while the scene is in view, and rests when it is not', async () => {
    const reports: IntersectionObserverCallback[] = []
    const RealObserver = globalThis.IntersectionObserver
    const observer = { observe: mock(), disconnect: mock() }
    globalThis.IntersectionObserver = function fake(
      report: IntersectionObserverCallback
    ) {
      reports.push(report)
      return observer
    } as unknown as typeof IntersectionObserver
    const show = (isIntersecting: boolean) =>
      act(() => {
        const entry = { isIntersecting, intersectionRatio: 1 }
        for (const report of reports) {
          report(
            [entry as IntersectionObserverEntry],
            observer as unknown as IntersectionObserver
          )
        }
      })

    const view = render(<SiteFooter />)
    const king = view.container.querySelector<HTMLElement>('[data-walks]')
    expect(king?.style.backgroundPosition).toBe('')
    show(true)
    await Bun.sleep(300)
    const midStride = king?.style.backgroundPosition
    expect(midStride).toMatch(/% 0%$/)
    show(false)
    await Bun.sleep(300)
    expect(king?.style.backgroundPosition).toBe(midStride ?? 'missing')
    globalThis.IntersectionObserver = RealObserver
  })
})

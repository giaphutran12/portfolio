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
    expect(hrefOf('X')).toBe(person.x)
  })

  test('describes the scene once', () => {
    const view = render(<SiteFooter />)
    const scene = view.getByRole('img')
    const text = scene.getAttribute('aria-label') ?? ''
    expect(text.length).toBeLessThan(340)
    expect(text).toContain('Baldwin IV')
    expect(text).toContain('Jerusalem')
    expect(scene.textContent).toBe('')
  })

  test('asks for the pictures only when the scene comes near', () => {
    const reports: IntersectionObserverCallback[] = []
    const RealObserver = globalThis.IntersectionObserver
    const observer = { observe: mock(), disconnect: mock() }
    globalThis.IntersectionObserver = function fake(
      report: IntersectionObserverCallback
    ) {
      reports.push(report)
      return observer
    } as unknown as typeof IntersectionObserver

    const view = render(<SiteFooter />)
    const scene = view.getByRole('img')
    expect(scene.dataset.loadsPictures).toBeUndefined()
    const loader = reports[0]
    act(() =>
      loader?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        observer as unknown as IntersectionObserver
      )
    )
    expect(scene.dataset.loadsPictures).toBe('true')
    expect(observer.disconnect).toHaveBeenCalledTimes(1)
    globalThis.IntersectionObserver = RealObserver
  })

  test('lets petals fall only once their drawing is there', async () => {
    const RealObserver = globalThis.IntersectionObserver
    const RealImage = globalThis.Image
    const drawings: (() => void)[] = []
    globalThis.Image = class {
      src = ''
      decode = () => new Promise<void>((done) => drawings.push(done))
    } as unknown as typeof Image
    globalThis.IntersectionObserver = class {
      constructor(private report: IntersectionObserverCallback) {}
      observe() {
        this.report(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver
        )
      }
      disconnect() {}
    } as unknown as typeof IntersectionObserver
    localStorage.setItem('footer-scene', '2')

    const { container } = render(<SiteFooter />)
    expect(container.querySelector('[data-scene="around"]')).not.toBeNull()
    expect(container.querySelector('canvas')).toBeNull()
    await act(async () => {
      for (const done of drawings) done()
    })
    expect(container.querySelectorAll('canvas').length).toBe(2)

    localStorage.clear()
    globalThis.Image = RealImage
    globalThis.IntersectionObserver = RealObserver
  })
})

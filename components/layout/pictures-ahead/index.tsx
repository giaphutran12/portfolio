'use client'

import { useEffect } from 'react'

const AT_ONCE = 3

function savesData(): boolean {
  const { connection } = navigator as Navigator & {
    connection?: { saveData?: boolean }
  }
  return connection?.saveData === true
}

const loaded = (picture: HTMLImageElement) =>
  new Promise<void>((resolve) => {
    if (picture.complete) resolve()
    picture.addEventListener('load', () => resolve(), { once: true })
    picture.addEventListener('error', () => resolve(), { once: true })
    picture.loading = 'eager'
  })

/**
 * Once the first screen is there, the pictures further on are fetched as well,
 * a few at a time and in the order of the story, so none is met half loaded.
 */
export function PicturesAhead() {
  useEffect(() => {
    if (savesData()) {
      console.info('[pictures] data saver is on, they load as they come')
      return
    }
    let isOver = false
    const fetchAll = async () => {
      const started = performance.now()
      const waiting = Array.from(
        document.querySelectorAll<HTMLImageElement>('main img[loading="lazy"]')
      )
      const total = waiting.length
      const work = async () => {
        while (!isOver) {
          const next = waiting.shift()
          if (!next) return
          await loaded(next)
        }
      }
      await Promise.all(Array.from({ length: AT_ONCE }, work))
      if (isOver) return
      const took = Math.round(performance.now() - started)
      console.info(`[pictures] ${total} fetched ahead in ${took} ms`)
    }
    if (document.readyState === 'complete') fetchAll()
    else window.addEventListener('load', fetchAll, { once: true })
    return () => {
      isOver = true
      window.removeEventListener('load', fetchAll)
    }
  }, [])
  return null
}

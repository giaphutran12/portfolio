'use client'

import { useEffect } from 'react'
import { savesData } from '@/lib/hooks/use-prefetch'

const AT_ONCE = 3

const loaded = (picture: HTMLImageElement) =>
  new Promise<void>((resolve) => {
    if (picture.complete) resolve()
    picture.addEventListener('load', () => resolve(), { once: true })
    picture.addEventListener('error', () => resolve(), { once: true })
    picture.loading = 'eager'
  })

async function loadInTurn(waiting: HTMLImageElement[], signal: AbortSignal) {
  while (!signal.aborted) {
    const next = waiting.shift()
    if (!next) return
    await loaded(next)
  }
}

async function fetchAll(signal: AbortSignal) {
  const started = performance.now()
  const waiting = Array.from(
    document.querySelectorAll<HTMLImageElement>('main img[loading="lazy"]')
  )
  const total = waiting.length
  await Promise.all(
    Array.from({ length: AT_ONCE }, () => loadInTurn(waiting, signal))
  )
  if (signal.aborted) return
  const took = Math.round(performance.now() - started)
  console.info(`[pictures] ${total} fetched ahead in ${took} ms`)
}

export function PicturesAhead() {
  useEffect(() => {
    if (savesData()) {
      console.info('[pictures] data saver is on, they load as they come')
      return
    }
    const gone = new AbortController()
    const { signal } = gone
    const start = () => fetchAll(signal)
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true, signal })
    return () => gone.abort()
  }, [])

  return null
}

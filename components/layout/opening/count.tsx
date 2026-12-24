'use client'

import { useEffect } from 'react'
import { getGraphics, knowsGraphics } from '@/components/effects/field/signal'
import { onKoiProgress } from '@/components/effects/koi/progress'
import { aheadOf } from '@/lib/climb'
import { climb, type Ready, shareOf } from './climb'
import { OPENS_MS } from './ring'

const FONTS = ['--next-font-display', '--next-font-body'] as const
/** Pictures that begin within this many screens belong to the opening. */
const SCREENS_AHEAD = 2.5
/** A busy moment slows the count down instead of making it jump. */
const MOST_STEP = 50

/** Counts every promise that settles. A failure is as good as an arrival. */
function countIn(
  waits: readonly Promise<unknown>[],
  tell: (share: number) => void
) {
  if (waits.length === 0) tell(1)
  let settled = 0
  for (const wait of waits) {
    wait
      .catch(() => undefined)
      .then(() => {
        settled += 1
        tell(settled / waits.length)
      })
  }
}

function firstPictures(): Promise<unknown>[] {
  const end = window.innerHeight * SCREENS_AHEAD
  return Array.from(document.images)
    .filter((image) => aheadOf(image.getBoundingClientRect()) < end)
    .map((image) => {
      image.loading = 'eager'
      return image.decode()
    })
}

function fonts(): Promise<unknown>[] {
  const style = getComputedStyle(document.documentElement)
  return FONTS.map((name) =>
    document.fonts.load(`1em ${style.getPropertyValue(name)}`)
  )
}

/** Follows what has arrived, and tells the ring, see ring.ts. */
export function Count() {
  useEffect(() => {
    const root = document.documentElement
    const cover = document.querySelector<HTMLElement>('[data-cover]')
    if (!(cover && root.dataset.opening === 'yes')) return
    const startedAt = performance.getEntriesByName('opening')[0]?.startTime ?? 0
    const ready: Ready = { fonts: 0, pictures: 0, koi: 0 }
    countIn(fonts(), (share) => {
      ready.fonts = share
    })
    countIn(firstPictures(), (share) => {
      ready.pictures = share
    })
    const forgetKoi = onKoiProgress((share) => {
      ready.koi = Math.max(ready.koi, share)
    })

    let frame = 0
    let fading = 0
    let shown = 0
    let last = startedAt

    const open = (age: number) => {
      const late = shareOf(ready) < 0.999 ? `, waited for ${missing()}` : ''
      console.info(`[opening] open after ${Math.round(age)} ms${late}`)
      try {
        sessionStorage.setItem('opened', 'yes')
      } catch {
        console.info('[opening] no session storage, it will show again')
      }
      root.dataset.opening = 'done'
      fading = window.setTimeout(() => {
        delete root.dataset.opening
      }, OPENS_MS)
    }
    const missing = () =>
      Object.entries(ready)
        .filter(([, share]) => share < 1)
        .map(([name]) => name)
        .join(', ')

    const step = (now: number) => {
      // Without real graphics there will be no koi to wait for.
      if (knowsGraphics() && !getGraphics()) ready.koi = 1
      const age = now - startedAt
      shown = climb({
        shown,
        ready: shareOf(ready),
        age,
        step: Math.min(MOST_STEP, now - last),
      })
      last = now
      cover.style.setProperty('--share', shown.toFixed(4))
      if (shown >= 1) open(age)
      else frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(fading)
      forgetKoi()
    }
  }, [])

  return null
}

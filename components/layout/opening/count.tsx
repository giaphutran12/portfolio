'use client'

import { useEffect } from 'react'
import { getGraphics, knowsGraphics } from '@/components/effects/field/signal'
import { onKoiProgress } from '@/components/effects/koi/page/loading-progress'
import { aheadOf } from '@/lib/climb'
import { climb, OPENS_MS, type Ready, shareOf } from './climb'

const FONTS = ['--next-font-display', '--next-font-body'] as const
const SCREENS_AHEAD = 2.5
const MOST_STEP = 50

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

const isWithoutKoi = () => knowsGraphics() && !getGraphics()

function rememberOpened() {
  try {
    sessionStorage.setItem('opened', 'yes')
  } catch {
    console.info('[opening] no session storage, it will show again')
  }
}

class Counting {
  private readonly startedAt =
    performance.getEntriesByName('opening')[0]?.startTime ?? 0
  private readonly ready: Ready = { fonts: 0, pictures: 0, koi: 0 }
  private readonly forgetKoi: () => void
  private frame = 0
  private fading = 0
  private shown = 0
  private last = this.startedAt

  constructor(private readonly cover: HTMLElement) {
    const { ready } = this
    countIn(fonts(), (share) => {
      ready.fonts = share
    })
    countIn(firstPictures(), (share) => {
      ready.pictures = share
    })
    this.forgetKoi = onKoiProgress((share) => {
      ready.koi = Math.max(ready.koi, share)
    })
    this.frame = requestAnimationFrame(this.step)
  }

  end() {
    cancelAnimationFrame(this.frame)
    window.clearTimeout(this.fading)
    this.forgetKoi()
  }

  private readonly step = (now: number) => {
    if (isWithoutKoi()) this.ready.koi = 1
    this.shown = climb({
      shown: this.shown,
      ready: shareOf(this.ready),
      age: now - this.startedAt,
      step: Math.min(MOST_STEP, now - this.last),
    })
    this.last = now
    this.cover.style.setProperty('--share', this.shown.toFixed(4))
    if (this.shown >= 1) this.open(now - this.startedAt)
    else this.frame = requestAnimationFrame(this.step)
  }

  private open(age: number) {
    const { dataset } = document.documentElement
    console.info(
      `[opening] open after ${Math.round(age)} ms${this.lateWords()}`
    )
    rememberOpened()
    dataset.opening = 'done'
    this.fading = window.setTimeout(() => {
      delete dataset.opening
    }, OPENS_MS)
  }

  private lateWords(): string {
    if (shareOf(this.ready) >= 0.999) return ''
    const missing = Object.entries(this.ready)
      .filter(([, share]) => share < 1)
      .map(([name]) => name)
    return `, waited for ${missing.join(', ')}`
  }
}

export function Count() {
  useEffect(() => {
    const cover = document.querySelector<HTMLElement>('[data-cover]')
    const isOpening = document.documentElement.dataset.opening === 'yes'
    if (!(cover && isOpening)) return
    const counting = new Counting(cover)
    return () => counting.end()
  }, [])

  return null
}

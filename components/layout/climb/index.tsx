'use client'

import { useEffect } from 'react'
import { isClimbing, setMover } from '@/lib/climb'
import { CLIMB_TAKEN } from '@/lib/climb-start'

const isParsed = () =>
  new Promise<void>((resolve) => {
    if (document.readyState !== 'loading') return resolve()
    document.addEventListener('DOMContentLoaded', () => resolve(), {
      once: true,
    })
  })

async function loadMover() {
  const [{ PageMover }] = await Promise.all([import('./mover'), isParsed()])
  return PageMover
}

function takeOver(PageMover: Awaited<ReturnType<typeof loadMover>>) {
  document.dispatchEvent(new Event(CLIMB_TAKEN))
  const mover = new PageMover()
  const giveBack = setMover(mover)
  console.info('[climb] the page climbs')
  return () => {
    giveBack()
    mover.drop()
  }
}

export function Climb() {
  useEffect(() => {
    if (!isClimbing()) return
    let isGone = false
    let close: (() => void) | undefined
    loadMover()
      .then((PageMover) => {
        if (!isGone) close = takeOver(PageMover)
      })
      .catch((error: unknown) => {
        const reason = error instanceof Error ? error.message : 'unknown'
        console.warn(`[climb] the wheel is not turned over: ${reason}`)
      })
    return () => {
      isGone = true
      close?.()
    }
  }, [])

  return null
}

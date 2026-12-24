'use client'

import { useEffect } from 'react'
import { isClimbing, setMover } from '@/lib/climb'
import { CLIMB_TAKEN } from '@/lib/climb-start'

const isParsed = () =>
  new Promise<void>((resolve) => {
    if (document.readyState !== 'loading') resolve()
    else {
      document.addEventListener('DOMContentLoaded', () => resolve(), {
        once: true,
      })
    }
  })

export function Climb() {
  useEffect(() => {
    if (!isClimbing()) return
    let close: (() => void) | undefined
    let isGone = false
    Promise.all([import('./mover'), isParsed()])
      .then(([{ PageMover }]) => {
        if (isGone) return
        document.dispatchEvent(new Event(CLIMB_TAKEN))
        const mover = new PageMover()
        const giveBack = setMover(mover)
        close = () => {
          giveBack()
          mover.drop()
        }
        console.info('[climb] the page climbs')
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

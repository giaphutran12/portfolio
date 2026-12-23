'use client'

import { useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import { Image } from '@/components/ui/image'
import s from './falls.module.css'

/**
 * One open screen for the waterfall, where the koi becomes a dragon. The pond
 * paints it. Visitors without the pond (reduced motion, no real graphics) get
 * a still picture of the same water instead.
 */
export function Falls() {
  const hasGraphics = useSyncExternalStore(onGraphics, getGraphics, () => false)
  return (
    <section className={s.falls} data-falls="" aria-hidden="true">
      {!hasGraphics && (
        <Image
          src="/pond/falls.webp"
          alt=""
          fill
          sizes="100vw"
          className={s.still}
          placeholder="empty"
        />
      )}
    </section>
  )
}

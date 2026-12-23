'use client'

import { useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import { Image } from '@/components/ui/image'
import s from './falls.module.css'

/**
 * The waterfall, where the koi becomes a dragon. The pond paints it, and while
 * the pond is open this section is long: the picture holds still and the scroll
 * drives the change. Visitors without the pond (reduced motion, no real
 * graphics) get one screen with a still picture of the finished dragon.
 */
export function Falls() {
  const hasGraphics = useSyncExternalStore(onGraphics, getGraphics, () => false)
  return (
    <section className={s.falls} data-falls="" aria-hidden="true">
      {!hasGraphics && (
        <Image
          src="/pond/dragon.webp"
          alt=""
          fill
          sizes="100vw"
          objectFit="contain"
          placeholder="empty"
        />
      )}
    </section>
  )
}

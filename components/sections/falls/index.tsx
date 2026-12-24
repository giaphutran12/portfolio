'use client'

import { useSyncExternalStore } from 'react'
import { getGraphics, onGraphics } from '@/components/effects/field/signal'
import { Image } from '@/components/ui/image'
import s from './falls.module.css'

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

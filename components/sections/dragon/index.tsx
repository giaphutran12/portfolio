'use client'

import { useSyncExternalStore } from 'react'
import { Ascent } from '@/components/effects/ascent'
import { Falls } from '@/components/sections/falls'
import s from './dragon.module.css'

const VERSIONS = [
  { key: 'opus', name: 'Opus' },
  { key: 'astra', name: 'Astra' },
] as const

const asked = () => new URLSearchParams(window.location.search).get('dragon')
const neverChanges = () => () => undefined

/**
 * The koi becomes a dragon. Visitors get the Opus version. An address with
 * `?dragon=` also shows the switch between both versions.
 */
export function Dragon() {
  const choice = useSyncExternalStore(neverChanges, asked, () => null)
  const current = choice === 'astra' ? 'astra' : 'opus'
  return (
    <>
      <div id="dragon" />
      {current === 'astra' ? <Ascent /> : <Falls />}
      {choice !== null && (
        <nav className={s.switch} aria-label="Dragon version">
          {VERSIONS.map(({ key, name }) => (
            <a
              key={key}
              className={s.choice}
              href={`?dragon=${key}#dragon`}
              aria-current={current === key ? 'true' : undefined}
            >
              {name}
            </a>
          ))}
        </nav>
      )}
    </>
  )
}

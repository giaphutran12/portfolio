'use client'

import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Ascent } from '@/components/effects/ascent'
import { Falls } from '@/components/sections/falls'
import s from './dragon.module.css'

const VERSIONS = [
  { key: 'opus', name: 'Opus' },
  { key: 'astra', name: 'Astra' },
] as const

const asked = () => new URLSearchParams(window.location.search).get('dragon')
const neverChanges = () => () => undefined

/** The two versions share the page's graphics, so a fresh load swaps them. */
function show(key: string) {
  window.location.assign(`?dragon=${key}#dragon`)
}

/**
 * The koi becomes a dragon. Visitors get the Opus version. An address with
 * `?dragon=` also shows the switch between both versions, outside the page
 * content so the koi do not bend its words.
 */
export function Dragon() {
  const choice = useSyncExternalStore(neverChanges, asked, () => null)
  const current = choice === 'astra' ? 'astra' : 'opus'
  return (
    <>
      <div id="dragon" />
      {current === 'astra' ? <Ascent /> : <Falls />}
      {choice !== null &&
        createPortal(
          <fieldset className={s.switch} aria-label="Dragon version">
            {VERSIONS.map(({ key, name }) => (
              <button
                key={key}
                type="button"
                className={s.choice}
                aria-pressed={current === key}
                onClick={() => show(key)}
              >
                {name}
              </button>
            ))}
          </fieldset>,
          document.body
        )}
    </>
  )
}

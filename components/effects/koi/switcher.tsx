'use client'

import { useSyncExternalStore } from 'react'
import s from './koi.module.css'

export const STYLE_EVENT = 'pond:style'

const STYLES = [
  { key: 'a', name: 'Ink wash' },
  { key: 'b', name: 'Shadow' },
  { key: 'c', name: 'Woodblock' },
] as const

const chosen = () =>
  new URLSearchParams(window.location.search).get('pond') ?? 'a'

function listen(listener: () => void) {
  window.addEventListener(STYLE_EVENT, listener)
  return () => window.removeEventListener(STYLE_EVENT, listener)
}

function choose(key: string) {
  const url = new URL(window.location.href)
  url.searchParams.set('pond', key)
  window.history.replaceState(window.history.state, '', url)
  window.dispatchEvent(new Event(STYLE_EVENT))
}

/** Only on the build that compares the three finishes. */
export function Switcher() {
  const current = useSyncExternalStore(listen, chosen, () => 'a')
  return (
    <fieldset className={s.switcher} aria-label="Style of the pond">
      {STYLES.map(({ key, name }) => (
        <button
          key={key}
          type="button"
          className={s.choice}
          aria-pressed={current === key}
          title={name}
          onClick={() => choose(key)}
        >
          {key}
        </button>
      ))}
    </fieldset>
  )
}

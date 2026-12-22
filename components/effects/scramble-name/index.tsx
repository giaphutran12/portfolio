'use client'

import { Fragment, useEffect, useRef } from 'react'
import s from './scramble-name.module.css'

const KATAKANA = 'アイウエオカキクケコサシスセソタチツテト'
const DURATION = 1500
const SWAP_EVERY = 70
const REST_BEFORE_REPLAY = 20_000

function lettersOf(word: string) {
  return Array.from(word, (letter, position) => ({
    id: `${word}-${position}`,
    letter,
  }))
}

interface ScrambleNameProps {
  name: string
}

export function ScrambleName({ name }: ScrambleNameProps) {
  const lettersRef = useRef<HTMLSpanElement>(null)
  const playRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const letters = Array.from(
      lettersRef.current?.querySelectorAll<HTMLElement>('[data-letter]') ?? []
    )
    if (
      letters.length === 0 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return
    }

    let frame = 0
    let playedAt = Number.NEGATIVE_INFINITY

    function restore() {
      cancelAnimationFrame(frame)
      frame = 0
      for (const letter of letters) delete letter.dataset.glyph
    }

    function play() {
      const startedAt = performance.now()
      if (frame || startedAt - playedAt < REST_BEFORE_REPLAY) return
      playedAt = startedAt
      let swappedAt = Number.NEGATIVE_INFINITY

      function step(now: number) {
        const progress = (now - startedAt) / DURATION
        if (progress >= 1) {
          restore()
          return
        }
        if (now - swappedAt > SWAP_EVERY) {
          swappedAt = now
          for (const [index, letter] of letters.entries()) {
            const settlesAt = 0.35 + (index / letters.length) * 0.65
            if (progress > settlesAt) {
              delete letter.dataset.glyph
            } else {
              letter.dataset.glyph =
                KATAKANA[Math.floor(Math.random() * KATAKANA.length)]
            }
          }
        }
        frame = requestAnimationFrame(step)
      }

      frame = requestAnimationFrame(step)
    }

    playRef.current = play
    const katakanaFamily = getComputedStyle(
      document.documentElement
    ).getPropertyValue('--next-font-katakana')
    let cancelled = false
    document.fonts
      .load(`1em ${katakanaFamily}`, KATAKANA)
      .catch(() => [])
      .then(() => {
        if (!cancelled) play()
      })

    return () => {
      cancelled = true
      playRef.current = null
      restore()
    }
  }, [])

  return (
    <span
      ref={lettersRef}
      aria-hidden="true"
      className={s.name}
      onPointerEnter={() => playRef.current?.()}
    >
      {name.split(' ').map((word) => (
        <Fragment key={word}>
          <span className={s.word}>
            {lettersOf(word).map(({ id, letter }) => (
              <span key={id} data-letter="">
                {letter}
              </span>
            ))}
          </span>{' '}
        </Fragment>
      ))}
    </span>
  )
}

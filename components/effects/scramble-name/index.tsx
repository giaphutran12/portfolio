'use client'

import { Fragment, useEffect, useRef } from 'react'
import { prefersStillness } from '@/lib/climb-start'
import s from './scramble-name.module.css'

const KATAKANA = 'アイウエオカキクケコサシスセソタチツテト'
const DURATION = 1500
const SWAP_EVERY = 70
const REST_BEFORE_REPLAY = 20_000
const FIRST_SETTLES_AT = 0.35

const anyGlyph = () => KATAKANA[Math.floor(Math.random() * KATAKANA.length)]

class Scramble {
  private frame = 0
  private playedAt = Number.NEGATIVE_INFINITY
  private swappedAt = Number.NEGATIVE_INFINITY

  constructor(private readonly letters: readonly HTMLElement[]) {}

  play() {
    const now = performance.now()
    if (this.frame || now - this.playedAt < REST_BEFORE_REPLAY) return
    this.playedAt = now
    this.swappedAt = Number.NEGATIVE_INFINITY
    this.frame = requestAnimationFrame(this.step)
  }

  restore() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    for (const letter of this.letters) delete letter.dataset.glyph
  }

  private readonly step = (now: number) => {
    const progress = (now - this.playedAt) / DURATION
    if (progress >= 1) return this.restore()
    if (now - this.swappedAt > SWAP_EVERY) {
      this.swappedAt = now
      this.swapGlyphs(progress)
    }
    this.frame = requestAnimationFrame(this.step)
  }

  private swapGlyphs(progress: number) {
    const { letters } = this
    for (const [index, { dataset }] of letters.entries()) {
      const share = index / letters.length
      const settlesAt = FIRST_SETTLES_AT + share * (1 - FIRST_SETTLES_AT)
      if (progress > settlesAt) delete dataset.glyph
      else dataset.glyph = anyGlyph()
    }
  }
}

function loadKatakana(): Promise<unknown> {
  const family = getComputedStyle(document.documentElement).getPropertyValue(
    '--next-font-katakana'
  )
  return document.fonts.load(`1em ${family}`, KATAKANA).catch(() => [])
}

function lettersOf(word: string) {
  return Array.from(word, (letter, position) => ({
    id: `${word}-${position}`,
    letter,
  }))
}

function Word({ word }: { word: string }) {
  return (
    <span className={s.word}>
      {lettersOf(word).map(({ id, letter }) => (
        <span key={id} data-letter="">
          {letter}
        </span>
      ))}
    </span>
  )
}

interface ScrambleNameProps {
  name: string
}

export function ScrambleName({ name }: ScrambleNameProps) {
  const nameRef = useRef<HTMLSpanElement>(null)
  const scrambleRef = useRef<Scramble | null>(null)

  useEffect(() => {
    const letters = Array.from(
      nameRef.current?.querySelectorAll<HTMLElement>('[data-letter]') ?? []
    )
    if (letters.length === 0 || prefersStillness()) return

    const scramble = new Scramble(letters)
    scrambleRef.current = scramble
    loadKatakana().then(() => scrambleRef.current?.play())
    return () => {
      scrambleRef.current = null
      scramble.restore()
    }
  }, [])

  return (
    <span
      ref={nameRef}
      aria-hidden="true"
      className={s.name}
      onPointerEnter={() => scrambleRef.current?.play()}
    >
      {name.split(' ').map((word) => (
        <Fragment key={word}>
          <Word word={word} />{' '}
        </Fragment>
      ))}
    </span>
  )
}

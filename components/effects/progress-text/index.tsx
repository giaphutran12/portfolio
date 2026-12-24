'use client'

import cn from 'clsx'
import { useRect } from 'hamo'
import { type CSSProperties, Fragment, type ReactNode, useRef } from 'react'
import {
  type UseScrollTriggerOptions,
  useScrollTrigger,
} from '@/hooks/use-scroll-trigger'
import { slugify } from '@/utils/strings'
import s from './progress-text.module.css'

const FAINT = 0.33

function defaultOnChange(node: HTMLSpanElement, value: boolean) {
  node.style.opacity = String(value ? 1 : FAINT)
}

function wordsOf(text: string) {
  const seen = new Map<string, number>()
  return text.split(' ').map((word) => {
    const slug = slugify(word) || 'word'
    const count = seen.get(slug) ?? 0
    seen.set(slug, count + 1)
    return { key: `${slug}-${count}`, word }
  })
}

type ProgressTextProps = {
  children: ReactNode
  start: UseScrollTriggerOptions['start']
  end: UseScrollTriggerOptions['end']
  transition?: CSSProperties['transition']
  onChange?: (node: HTMLSpanElement, value: boolean) => void
  className?: string
  style?: CSSProperties
}

export function ProgressText({
  children,
  start = 'top top',
  end = 'bottom bottom',
  transition = '600ms opacity ease-out',
  onChange = defaultOnChange,
  className,
  style,
}: ProgressTextProps) {
  const [setRectRef, rect] = useRect()
  const wordsRef = useRef<HTMLSpanElement[]>([])

  useScrollTrigger({
    rect,
    start,
    end,
    onProgress: ({ progress }) => {
      for (const [index, node] of wordsRef.current.entries()) {
        onChange(node, progress > index / wordsRef.current.length)
      }
    },
  })

  if (typeof children !== 'string') {
    console.warn('ProgressText children should be a string')
    return children
  }

  return (
    <span
      ref={setRectRef}
      className={cn(s.progressText, className)}
      style={{ '--transition': transition, ...style }}
    >
      {wordsOf(children).map(({ key, word }, index) => (
        <Fragment key={key}>
          <span
            className={s.word}
            ref={(node) => {
              if (node) wordsRef.current[index] = node
            }}
            style={{ opacity: FAINT }}
          >
            {word}
          </span>{' '}
        </Fragment>
      ))}
    </span>
  )
}

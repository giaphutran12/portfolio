'use client'

import cn from 'clsx'
import { useRect, useWindowSize } from 'hamo'
import {
  createContext,
  type HTMLAttributes,
  type ReactNode,
  useContext,
  useRef,
} from 'react'
import { useScrollTrigger } from '@/hooks/use-scroll-trigger'
import s from './fold.module.css'

const FoldContext = createContext(false)

export function useFold() {
  return useContext(FoldContext)
}

type FoldProps = HTMLAttributes<HTMLDivElement> & {
  children?: ReactNode
  className?: string
  type?: 'bottom' | 'top'
  disabled?: boolean
  overlay?: boolean
  parallax?: boolean
}

export function Fold({
  children,
  className,
  disabled = false,
  type = 'bottom',
  overlay = true,
  parallax = true,
  ...props
}: FoldProps) {
  const { height: windowHeight = 0 } = useWindowSize()
  const [setRectRef, { top = 0, bottom = 0 }] = useRect({})
  const overlayRef = useRef<HTMLDivElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)

  const showProgress = (progress: number) => {
    for (const { current } of [overlayRef, stickyRef]) {
      current?.style.setProperty('--progress', String(progress))
    }
  }

  useScrollTrigger({
    start: `${top} top`,
    end: `${top + windowHeight} top`,
    disabled: disabled || type === 'bottom',
    onProgress: ({ progress }) => showProgress(1 - progress),
  })

  useScrollTrigger({
    start: `${bottom - windowHeight} bottom`,
    end: `${bottom} bottom`,
    disabled: disabled || type === 'top',
    onProgress: ({ progress }) => showProgress(progress),
  })

  return (
    <FoldContext.Provider value={true}>
      <div
        ref={setRectRef}
        className={cn(
          s.fold,
          disabled && s.isDisabled,
          type === 'bottom' && s.isBottom,
          type === 'top' && s.isTop,
          overlay && s.isOverlay,
          parallax && s.isParallax,
          className
        )}
        {...props}
      >
        <div className={s.sticky} ref={stickyRef}>
          {children}
        </div>
        <div className={s.overlay} ref={overlayRef} />
      </div>
    </FoldContext.Provider>
  )
}

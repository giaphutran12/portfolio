'use client'

import cn from 'clsx'
import type { Ref } from 'react'
import s from './dog.module.css'

export type DogSpot = 'hero' | 'edge'

interface DogProps {
  spot: DogSpot
  isWalking: boolean
  isChatOpen: boolean
  onClick: () => void
  onArrive: () => void
  onApproach: () => void
  ref?: Ref<HTMLButtonElement>
}

export function Dog({
  spot,
  isWalking,
  isChatOpen,
  onClick,
  onArrive,
  onApproach,
  ref,
}: DogProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(s.dog, isWalking && spot === 'hero' && s.isWalking)}
      data-spot={spot}
      data-testid="dog"
      aria-label="Ask me anything. Opens a chat about Edward."
      aria-haspopup="dialog"
      aria-expanded={isChatOpen}
      onClick={onClick}
      onPointerEnter={onApproach}
      onFocus={onApproach}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) onArrive()
      }}
    >
      <span className={s.bubble} aria-hidden="true">
        ask me anything
      </span>
      <span className={s.sprite} aria-hidden="true" />
    </button>
  )
}

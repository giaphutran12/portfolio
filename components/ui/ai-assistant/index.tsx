'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { Dog, type DogSpot } from './dog'

const loadChat = () => import('./chat').then((mod) => mod.Chat)
const Chat = dynamic(loadChat, { ssr: false })

const LEAVES_HERO_AT = 0.6

export function AiAssistant() {
  const [isReady, setIsReady] = useState(false)
  const [isWalking, setIsWalking] = useState(false)
  const [spot, setSpot] = useState<DogSpot>('hero')
  const [isOpen, setIsOpen] = useState(false)
  const [wasOpened, setWasOpened] = useState(false)
  const dogRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const isStill = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    const updateSpot = () => {
      setSpot(
        window.scrollY > window.innerHeight * LEAVES_HERO_AT ? 'edge' : 'hero'
      )
    }

    const appear = () => {
      updateSpot()
      setIsWalking(!isStill && window.scrollY === 0)
      setIsReady(true)
    }

    const timer = window.setTimeout(appear, 1200)
    window.addEventListener('scroll', updateSpot, { passive: true })
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', updateSpot)
    }
  }, [])

  const open = () => {
    setWasOpened(true)
    setIsOpen(true)
  }

  const close = () => {
    setIsOpen(false)
    dogRef.current?.focus({ preventScroll: true })
  }

  if (!isReady) return null

  return (
    <>
      <Dog
        ref={dogRef}
        spot={spot}
        isWalking={isWalking}
        isChatOpen={isOpen}
        onClick={isOpen ? close : open}
        onArrive={() => setIsWalking(false)}
        onApproach={() => {
          loadChat().catch(() => {
            console.warn('[chat] could not preload the chat panel')
          })
        }}
      />
      {wasOpened && <Chat isOpen={isOpen} onClose={close} />}
    </>
  )
}

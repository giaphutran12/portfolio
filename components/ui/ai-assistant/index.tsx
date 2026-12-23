'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { journey } from '@/lib/climb'
import { Eye, type EyeSpot } from './eye'

const loadChat = () => import('./chat').then((mod) => mod.Chat)
const Chat = dynamic(loadChat, { ssr: false })

const LEAVES_HERO_AT = 0.6

export function AiAssistant() {
  const [isReady, setIsReady] = useState(false)
  const [isArriving, setIsArriving] = useState(false)
  const [spot, setSpot] = useState<EyeSpot>('hero')
  const [isOpen, setIsOpen] = useState(false)
  const [wasOpened, setWasOpened] = useState(false)
  const eyeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const isStill = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    const updateSpot = () => {
      setSpot(journey() > window.innerHeight * LEAVES_HERO_AT ? 'edge' : 'hero')
    }

    const appear = () => {
      updateSpot()
      setIsArriving(!isStill && journey() < 1)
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
    eyeRef.current?.focus({ preventScroll: true })
  }

  if (!isReady) return null

  return (
    <>
      <Eye
        ref={eyeRef}
        spot={spot}
        isArriving={isArriving}
        isChatOpen={isOpen}
        onClick={isOpen ? close : open}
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

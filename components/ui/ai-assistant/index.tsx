'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { journey } from '@/lib/climb'
import { prefersStillness } from '@/lib/climb-start'
import { Eye, type EyeSpot } from './eye'

const loadChat = () => import('./chat').then((mod) => mod.Chat)
const Chat = dynamic(loadChat, { ssr: false })

const LEAVES_HERO_AT = 0.6
const APPEARS_AFTER_MS = 1200

type Entrance = 'hidden' | 'arriving' | 'settled'
type Conversation = 'unopened' | 'open' | 'closed'

const spotNow = (): EyeSpot =>
  journey() > window.innerHeight * LEAVES_HERO_AT ? 'edge' : 'hero'

const entranceNow = (): Entrance =>
  !prefersStillness() && journey() < 1 ? 'arriving' : 'settled'

function preloadChat() {
  loadChat().catch(() => {
    console.warn('[chat] could not preload the chat panel')
  })
}

function useEntrance() {
  const [entrance, setEntrance] = useState<Entrance>('hidden')
  const [spot, setSpot] = useState<EyeSpot>('hero')

  useEffect(() => {
    const updateSpot = () => setSpot(spotNow())
    const appear = () => {
      updateSpot()
      setEntrance(entranceNow())
    }

    const timer = window.setTimeout(appear, APPEARS_AFTER_MS)
    window.addEventListener('scroll', updateSpot, { passive: true })
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', updateSpot)
    }
  }, [])

  return { entrance, spot }
}

export function AiAssistant() {
  const { entrance, spot } = useEntrance()
  const [conversation, setConversation] = useState<Conversation>('unopened')
  const eyeRef = useRef<HTMLButtonElement>(null)
  const isOpen = conversation === 'open'

  const open = () => setConversation('open')

  const close = () => {
    setConversation('closed')
    eyeRef.current?.focus({ preventScroll: true })
  }

  if (entrance === 'hidden') return null

  return (
    <>
      <Eye
        ref={eyeRef}
        spot={spot}
        isArriving={entrance === 'arriving'}
        isChatOpen={isOpen}
        onClick={isOpen ? close : open}
        onApproach={preloadChat}
      />
      {conversation !== 'unopened' && <Chat isOpen={isOpen} onClose={close} />}
    </>
  )
}

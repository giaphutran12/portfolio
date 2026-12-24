'use client'

import { useEffect, useRef, useState } from 'react'
import { ASLEEP } from '@/lib/chat/limits'
import { ChatPanel, type Message } from './chat-panel'

const STORAGE_KEY = 'edward-portfolio-chat-2'
const MOST_SENT = 20

function readSavedMessages(): Message[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved) ? (saved as Message[]) : []
  } catch {
    console.warn('[chat] saved messages were unreadable, starting fresh')
    return []
  }
}

function saveMessages(messages: Message[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
  } catch {
    console.warn(`[chat] storage refused ${messages.length} messages`)
  }
}

async function askTheDragon(history: readonly Message[]): Promise<string> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history.slice(-MOST_SENT) }),
    })
    if (!response.ok) console.warn(`[chat] status ${response.status}`)
    const isText = response.headers.get('Content-Type')?.includes('text/plain')
    return isText ? await response.text() : ASLEEP
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'unknown'
    console.warn(`[chat] request failed: ${reason}`)
    return ASLEEP
  }
}

function useMessages() {
  const [messages, setMessages] = useState<Message[]>(readSavedMessages)
  const [isLoading, setIsLoading] = useState(false)
  const isSendingRef = useRef(false)

  useEffect(() => saveMessages(messages), [messages])

  const send = async (text: string) => {
    const question = text.trim()
    if (!question || isSendingRef.current) return

    isSendingRef.current = true
    const history: Message[] = [
      ...messages,
      { role: 'user', content: question },
    ]
    setMessages(history)
    setIsLoading(true)
    const reply = await askTheDragon(history)
    setMessages([...history, { role: 'assistant', content: reply }])
    setIsLoading(false)
    isSendingRef.current = false
  }

  return { messages, isLoading, send }
}

function useCloseOnEscape(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])
}

interface ChatProps {
  isOpen: boolean
  onClose: () => void
}

export function Chat({ isOpen, onClose }: ChatProps) {
  const { messages, isLoading, send } = useMessages()
  useCloseOnEscape(isOpen, onClose)

  return (
    <ChatPanel
      open={isOpen}
      messages={messages}
      isLoading={isLoading}
      onClose={onClose}
      onSend={send}
    />
  )
}

'use client'

import cn from 'clsx'
import { useEffect, useRef } from 'react'
import { LONGEST_QUESTION } from '@/lib/chat/limits'
import s from './ai-assistant.module.css'
import { MessageContent } from './message-content'

export interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface ChatPanelProps {
  open: boolean
  messages: Message[]
  isLoading: boolean
  onClose: () => void
  onSend: (text: string) => void
}

type ChatScrollState = {
  open: boolean
  messageCount: number
  isLoading: boolean
}

const QUICK_PROMPTS = [
  'What is Tower?',
  'What is he good at?',
  'What did he do at TinyFish?',
  'How do I reach him?',
]

function TypingIndicator() {
  return (
    <div className={cn(s.message, s.messageAssistant)}>
      <div className={s.typingIndicator}>
        <span className={s.typingDot} />
        <span className={s.typingDot} />
        <span className={s.typingDot} />
      </div>
    </div>
  )
}

export function shouldAutoScroll(
  previous: ChatScrollState | undefined,
  next: ChatScrollState
) {
  if (!next.open) {
    return false
  }

  if (!previous) {
    return true
  }

  return (
    (!previous.open && next.open) ||
    previous.messageCount !== next.messageCount ||
    previous.isLoading !== next.isLoading
  )
}

export function ChatPanel({
  open,
  messages,
  isLoading,
  onClose,
  onSend,
}: ChatPanelProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const previousScrollStateRef = useRef<ChatScrollState | undefined>(undefined)

  useEffect(() => {
    const nextState = {
      open,
      messageCount: messages.length,
      isLoading,
    }

    if (shouldAutoScroll(previousScrollStateRef.current, nextState)) {
      messagesEndRef.current?.scrollIntoView({ block: 'nearest' })
    }

    previousScrollStateRef.current = nextState
  }, [open, messages.length, isLoading])

  useEffect(() => {
    if (open && !isLoading) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [open, isLoading])

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = inputRef.current?.value.trim()
    if (!text) return
    onSend(text)
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Ask about Edward"
      className={cn(s.chatPanel, open && s.chatPanelOpen)}
      aria-hidden={!open}
      inert={!open}
      data-lenis-prevent=""
    >
      <div className={s.chatHeader}>
        <h2 className={s.chatTitle}>Ask about Edward</h2>
        <button
          type="button"
          className={s.chatClose}
          onClick={onClose}
          aria-label="Close chat"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      <div className={s.messages} aria-live="polite" data-lenis-prevent="">
        {messages.length === 0 && (
          <p className={cn(s.message, s.messageAssistant)}>
            Woof. I know what Edward built. If I don’t know something, I say so.
          </p>
        )}
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={cn(
              s.message,
              message.role === 'user' ? s.messageUser : s.messageAssistant
            )}
          >
            {message.role === 'assistant' ? (
              <MessageContent content={message.content} />
            ) : (
              message.content
            )}
          </div>
        ))}
        {isLoading && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {messages.length === 0 && (
        <div className={s.quickPrompts}>
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className={s.quickPrompt}
              onClick={() => onSend(prompt)}
              disabled={isLoading}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      <form className={s.inputArea} onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          type="text"
          maxLength={LONGEST_QUESTION}
          className={s.input}
          placeholder="Ask me anything"
          disabled={isLoading}
          aria-label="Your question"
        />
        <button type="submit" className={s.sendButton} disabled={isLoading}>
          Send
        </button>
      </form>
    </div>
  )
}

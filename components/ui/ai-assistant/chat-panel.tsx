'use client'

import cn from 'clsx'
import { type FormEvent, type RefObject, useEffect, useRef } from 'react'
import { LONGEST_QUESTION } from '@/lib/chat/limits'
import s from './ai-assistant.module.css'
import { MessageContent } from './message-content'

const QUICK_PROMPTS = [
  'What is Tower?',
  'What is he good at?',
  'What did he do at TinyFish?',
  'How do I reach him?',
]

export interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface ChatScrollState {
  open: boolean
  messageCount: number
  isLoading: boolean
}

export function shouldAutoScroll(
  previous: ChatScrollState | undefined,
  next: ChatScrollState
) {
  if (!next.open) return false
  if (!previous?.open) return true
  return (
    previous.messageCount !== next.messageCount ||
    previous.isLoading !== next.isLoading
  )
}

function useScrollToNewest(
  endRef: RefObject<HTMLElement | null>,
  { open, messageCount, isLoading }: ChatScrollState
) {
  const previousRef = useRef<ChatScrollState | undefined>(undefined)

  useEffect(() => {
    const next = { open, messageCount, isLoading }
    if (shouldAutoScroll(previousRef.current, next)) {
      endRef.current?.scrollIntoView({ block: 'nearest' })
    }
    previousRef.current = next
  }, [endRef, open, messageCount, isLoading])
}

function CloseIcon() {
  return (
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
  )
}

function ChatHeader({ onClose }: { onClose: () => void }) {
  return (
    <div className={s.chatHeader}>
      <h2 className={s.chatTitle}>Ask about Edward</h2>
      <button
        type="button"
        className={s.chatClose}
        onClick={onClose}
        aria-label="Close chat"
      >
        <CloseIcon />
      </button>
    </div>
  )
}

function Greeting() {
  return (
    <p className={cn(s.message, s.messageAssistant)}>
      I know what Edward built. If I don’t know something, I say so.
    </p>
  )
}

function MessageBubble({ role, content }: Message) {
  if (role === 'user') {
    return <div className={cn(s.message, s.messageUser)}>{content}</div>
  }
  return (
    <div className={cn(s.message, s.messageAssistant)}>
      <MessageContent content={content} />
    </div>
  )
}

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

interface QuickPromptsProps {
  isLoading: boolean
  onSend: (text: string) => void
}

function QuickPrompts({ isLoading, onSend }: QuickPromptsProps) {
  return (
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
  )
}

interface QuestionFormProps extends QuickPromptsProps {
  inputRef: RefObject<HTMLInputElement | null>
}

function QuestionForm({ inputRef, isLoading, onSend }: QuestionFormProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const input = inputRef.current
    const text = input?.value.trim()
    if (!(input && text)) return
    onSend(text)
    input.value = ''
  }

  return (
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
  )
}

interface ChatPanelProps {
  open: boolean
  messages: Message[]
  isLoading: boolean
  onClose: () => void
  onSend: (text: string) => void
}

export function ChatPanel({
  open,
  messages,
  isLoading,
  onClose,
  onSend,
}: ChatPanelProps) {
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const messageCount = messages.length
  const isEmpty = messageCount === 0

  useScrollToNewest(endRef, { open, messageCount, isLoading })

  useEffect(() => {
    if (open && !isLoading) inputRef.current?.focus({ preventScroll: true })
  }, [open, isLoading])

  return (
    <div
      role="dialog"
      aria-label="Ask about Edward"
      className={cn(s.chatPanel, open && s.chatPanelOpen)}
      aria-hidden={!open}
      inert={!open}
      data-lenis-prevent=""
    >
      <ChatHeader onClose={onClose} />
      <div className={s.messages} aria-live="polite" data-lenis-prevent="">
        {isEmpty && <Greeting />}
        {messages.map((message, index) => (
          <MessageBubble key={`${message.role}-${index}`} {...message} />
        ))}
        {isLoading && <TypingIndicator />}
        <div ref={endRef} />
      </div>
      {isEmpty && <QuickPrompts isLoading={isLoading} onSend={onSend} />}
      <QuestionForm inputRef={inputRef} isLoading={isLoading} onSend={onSend} />
    </div>
  )
}

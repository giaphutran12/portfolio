import { NextResponse } from 'next/server'
import { z } from 'zod'
import { answer } from '@/lib/chat/answer'
import { ASLEEP, LONGEST_QUESTION, LONGEST_REPLY } from '@/lib/chat/limits'
import { getClientIP, rateLimit, rateLimiters } from '@/lib/utils/rate-limit'

const LONGEST_HISTORY = 50

const requestSchema = z
  .object({
    messages: z
      .array(
        z.object({ role: z.enum(['user', 'assistant']), content: z.string() })
      )
      .min(1)
      .max(LONGEST_HISTORY),
  })
  .refine(({ messages }) => messages.at(-1)?.role === 'user')

const TEXT = { 'Content-Type': 'text/plain; charset=utf-8' } as const
const LONGEST = { user: LONGEST_QUESTION, assistant: LONGEST_REPLY } as const

function tooManyQuestions(resetIn: number) {
  console.warn('[chat] rate limit reached')
  return new Response('That is a lot of questions. Try again in a minute.', {
    status: 429,
    headers: { ...TEXT, 'Retry-After': String(resetIn) },
  })
}

const refused = (error: string) => NextResponse.json({ error }, { status: 400 })

function tooLong() {
  return new Response(
    `That is too long for a dragon. Keep it under ${LONGEST_QUESTION} characters.`,
    { status: 413, headers: TEXT }
  )
}

export async function POST(request: Request) {
  const limit = rateLimit(`chat:${getClientIP(request)}`, rateLimiters.standard)
  if (!limit.success) return tooManyQuestions(limit.resetIn)

  const body: unknown = await request.json().catch(() => undefined)
  if (body === undefined) return refused('Invalid JSON')

  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return refused('Invalid request body')

  const { messages } = parsed.data
  const question = messages.at(-1)?.content ?? ''
  if (question.length > LONGEST_QUESTION) return tooLong()

  const reply = await answer(
    messages.map(({ role, content }) => ({
      role,
      content: content.slice(0, LONGEST[role]),
    }))
  )
  if (reply === null)
    return new Response(ASLEEP, { status: 503, headers: TEXT })
  return new Response(reply, { status: 200, headers: TEXT })
}

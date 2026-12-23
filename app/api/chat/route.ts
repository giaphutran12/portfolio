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

export async function POST(request: Request) {
  const limit = rateLimit(`chat:${getClientIP(request)}`, rateLimiters.standard)
  if (!limit.success) {
    console.warn('[chat] rate limit reached')
    return new Response('That is a lot of questions. Try again in a minute.', {
      status: 429,
      headers: { ...TEXT, 'Retry-After': String(limit.resetIn) },
    })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const { messages } = parsed.data
  if ((messages.at(-1)?.content.length ?? 0) > LONGEST_QUESTION) {
    return new Response(
      `That is too long for a dragon. Keep it under ${LONGEST_QUESTION} characters.`,
      { status: 413, headers: TEXT }
    )
  }

  const reply = await answer(
    messages.map(({ role, content }) => ({
      role,
      content: content.slice(
        0,
        role === 'user' ? LONGEST_QUESTION : LONGEST_REPLY
      ),
    }))
  )
  return new Response(reply ?? ASLEEP, {
    status: reply === null ? 503 : 200,
    headers: TEXT,
  })
}

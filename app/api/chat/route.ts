import { NextResponse } from 'next/server'
import OpenAI from 'openai'
import { z } from 'zod'
import { getFallbackAnswer, SYSTEM_PROMPT } from '@/lib/content/chat-facts'
import { resolveChatProviders } from '@/lib/integrations/chat/providers'
import { isKimiAuthError } from '@/lib/integrations/kimi/config'
import { getClientIP, rateLimit, rateLimiters } from '@/lib/utils/rate-limit'

const requestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .max(50),
})

const STREAM_HEADERS = {
  'Content-Type': 'text/plain; charset=utf-8',
} as const

type StreamChunk = OpenAI.Chat.Completions.ChatCompletionChunk

type TextStreamResponse =
  | { ok: true; response: Response }
  | { ok: false; error: unknown }

async function streamTextResponse(
  stream: AsyncIterable<StreamChunk>
): Promise<TextStreamResponse> {
  const encoder = new TextEncoder()
  const iterator = stream[Symbol.asyncIterator]()
  let didEmit = false
  let pendingError: unknown = null

  const readable = new ReadableStream({
    async pull(controller) {
      try {
        const chunk = await iterator.next()

        if (chunk.done) {
          controller.close()
          return
        }

        const content = chunk.value.choices[0]?.delta?.content || ''
        if (content) {
          didEmit = true
          controller.enqueue(encoder.encode(content))
        }
      } catch (error) {
        pendingError =
          error instanceof Error ? error : new Error('Unknown stream error')
        controller.error(pendingError)
      }
    },
    async cancel() {
      await iterator.return?.()
    },
  })

  if (pendingError && !didEmit) {
    return {
      ok: false,
      error: pendingError,
    }
  }

  return {
    ok: true,
    response: new Response(readable, {
      headers: STREAM_HEADERS,
    }),
  }
}

export async function POST(request: Request) {
  const ip = getClientIP(request)
  const limitResult = rateLimit(`chat:${ip}`, rateLimiters.standard)

  if (!limitResult.success) {
    return new Response('Too many requests', {
      status: 429,
      headers: { 'Retry-After': String(limitResult.resetIn) },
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
  const lastMessage = messages[messages.length - 1]
  const providers = resolveChatProviders()

  if (providers.length === 0) {
    const answer = getFallbackAnswer(lastMessage?.content || '')
    return new Response(answer, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  let lastError: unknown

  for (const provider of providers) {
    const client = new OpenAI({
      apiKey: provider.apiKey,
      baseURL: provider.baseURL,
    })

    try {
      const stream = await client.chat.completions.create({
        model: provider.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...messages.map((m) => ({ role: m.role, content: m.content })),
        ],
        stream: true,
      })

      const streamed = await streamTextResponse(stream)
      if (streamed.ok) {
        return streamed.response
      }

      lastError = streamed.error

      if (provider.name === 'kimi') {
        if (isKimiAuthError(streamed.error)) {
          console.error(
            `[CHAT] Kimi auth failed. Moonshot rejected API key for baseURL=${provider.baseURL}. Falling back to OpenAI if configured.`
          )
        } else {
          console.error(
            '[CHAT] Kimi failed during streaming. Falling back to OpenAI if configured.',
            streamed.error
          )
        }
      }
    } catch (error) {
      lastError = error

      if (provider.name === 'kimi') {
        if (isKimiAuthError(error)) {
          console.error(
            `[CHAT] Kimi auth failed. Moonshot rejected API key for baseURL=${provider.baseURL}. Falling back to OpenAI if configured.`
          )
        } else {
          console.error(
            '[CHAT] Kimi failed before streaming. Falling back to OpenAI if configured.',
            error
          )
        }
      }
    }
  }

  console.error('[CHAT] Streaming error:', lastError)
  const answer = getFallbackAnswer(lastMessage?.content || '')
  return new Response(answer, {
    status: 200,
    headers: STREAM_HEADERS,
  })
}

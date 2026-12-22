import OpenAI from 'openai'
import {
  type ChatProvider,
  resolveChatProviders,
} from '@/lib/integrations/chat/providers'
import { asksForAnOpinion, pickNotes } from './knowledge'
import {
  type CheckedAgainst,
  findProblem,
  finishReply,
  NOT_SAID,
  NOT_SURE,
  writeInstructions,
} from './reply'

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

const MOST_HISTORY = 8
const MOST_TOKENS = 1500
const TIMEOUT_MS = 20_000

export function errorCode(error: unknown): string {
  if (typeof error !== 'object' || error === null) return 'unknown'
  const { code, status, name } = error as Record<string, unknown>
  return [code, status, name].filter(Boolean).join(' ') || 'unknown'
}

async function ask(
  provider: ChatProvider,
  instructions: string,
  history: readonly ChatMessage[]
): Promise<string> {
  const client = new OpenAI({
    apiKey: provider.apiKey,
    ...(provider.baseURL ? { baseURL: provider.baseURL } : {}),
    timeout: TIMEOUT_MS,
    maxRetries: 1,
  })
  const completion = await client.chat.completions.create({
    model: provider.model,
    messages: [{ role: 'system', content: instructions }, ...history],
    ...(provider.name === 'openai'
      ? { max_completion_tokens: MOST_TOKENS, reasoning_effort: 'low' }
      : { max_tokens: MOST_TOKENS }),
  })
  return completion.choices[0]?.message?.content ?? ''
}

async function askTheFirstAwake(
  instructions: string,
  history: readonly ChatMessage[]
): Promise<string | null> {
  const providers = resolveChatProviders()
  if (providers.length === 0) console.error('[chat] no model key is set')

  for (const provider of providers) {
    try {
      return await ask(provider, instructions, history)
    } catch (error) {
      console.error(
        `[chat] ${provider.name} ${provider.model} failed: ${errorCode(error)}`
      )
    }
  }
  return null
}

/** Returns null when no model could answer. */
export async function answer(
  messages: readonly ChatMessage[]
): Promise<string | null> {
  const questions = messages.filter(({ role }) => role === 'user')
  const question = questions.at(-1)?.content ?? ''
  const picked = pickNotes(question, questions.at(-2)?.content)
  const isOpinion = asksForAnOpinion(question)
  const instructions = writeInstructions(picked, isOpinion)
  const history = messages.slice(-MOST_HISTORY)
  const against: CheckedAgainst = { facts: instructions, question, isOpinion }

  let correction = ''
  for (const attempt of [1, 2]) {
    const reply = await askTheFirstAwake(instructions + correction, history)
    if (reply === null) return null

    const problem = findProblem(reply, against)
    if (!problem) {
      console.info(`[chat] answered from ${picked.length} notes`)
      return finishReply(reply, picked)
    }
    console.warn(`[chat] reply ${attempt} refused: ${problem}`)
    correction = `\n\nYOUR LAST DRAFT WAS REFUSED (${problem}). Use only numbers and reasons written in FACTS, and speak about Edward as "he".`
  }
  return isOpinion ? NOT_SAID : NOT_SURE
}
